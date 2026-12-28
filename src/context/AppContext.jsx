import {portal as currentPortal,base as campusBase} from '../services/campus.js';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';


import { FREE_RESUME_LIMIT } from '../types/resumeSchema.js';
import { apiFetch, setCsrfToken } from '../services/apiClient.js';

const AppContext = createContext(null);

const EMPTY_STUDENT = {
  name: 'Student',
  initials: 'ST',
  headline: 'JobReady Member',
  college: '',
  location: '',
  targetRole: '',
  email: '',
  phone: '',
  github: '',
  linkedin: '',
  portfolio: '',
  cgpa: '',
  photoUrl: '',
  programDay: 1,
  programTotalDays: 30,
  readinessScore: 0,
  readinessBreakdown: {
    coding: 0,
    aptitude: 0,
    interview: 0,
    plan: 0,
  },
  skills: [],
  todayTasks: [],
  planItems: [],
  suggestedForYou: [],
};

const STORAGE_KEYS = {
  RESUMES_GENERATED: 'jobready_resumes_generated',
  BONUS_CREDITS: 'jobready_bonus_credits',
  BONUS_3_GRANTED: 'jobready_bonus_3_granted_v1',
  SUBSCRIPTION: 'jobready_subscription',
  INTAKE: 'jobready_resume_intake_v3',
};

const LOCAL_RESUME_STORAGE_KEYS = [
  'jobready_resume_intake_v3',
  'jobready_resume_intake_v2',
  'jobready_resume_intake_v1',
  'jobready_resume_versions_v2',
  'jobready_resume_versions_v1',
  'jobready_resume_active_version_v2',
  'jobready_resume_active_version_v1',
];

function clearLocalResumeDrafts() {
  try {
    for (const k of LOCAL_RESUME_STORAGE_KEYS) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

function readStoredCount() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RESUMES_GENERATED);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function readStoredBonusCredits() {
  try {
    const existing = Number(localStorage.getItem(STORAGE_KEYS.BONUS_CREDITS) || 0);
    const safeExisting = Number.isFinite(existing) && existing >= 0 ? existing : 0;
    const alreadyGranted = localStorage.getItem(STORAGE_KEYS.BONUS_3_GRANTED) === '1';
    if (!alreadyGranted) {
      const updated = safeExisting + 3;
      localStorage.setItem(STORAGE_KEYS.BONUS_CREDITS, String(updated));
      localStorage.setItem(STORAGE_KEYS.BONUS_3_GRANTED, '1');
      return updated;
    }
    return safeExisting;
  } catch {
    return 3;
  }
}

function readStoredSubscription() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SUBSCRIPTION);
    return raw ? JSON.parse(raw) : { active: false };
  } catch {
    return { active: false };
  }
}

export function AppProvider({ children }) {
  const [darkMode, setDarkMode] = useState(false);
  const [presenterMode, setPresenterMode] = useState(false);

  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [googleClientId, setGoogleClientId] = useState('');
  const [onboardingDone, setOnboardingDone] = useState(false);

  const [student, setStudent] = useState(EMPTY_STUDENT);
  const [studentDashboard, setStudentDashboard] = useState(null);
  const [batchJobsData, setBatchJobsData] = useState({
    adminPicks: [],
    sampleJob: null,
    applications: [],
  });

  const [posts, setPosts] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [savedJobIds, setSavedJobIds] = useState([]);
  const [appliedJobs, setAppliedJobs] = useState({});
  const [selectedJobId, setSelectedJobId] = useState('');

  const [resumeFiles, setResumeFiles] = useState({});
  const [atsScore, setAtsScore] = useState(null);
  const [resumesGenerated, setResumesGenerated] = useState(readStoredCount);

  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [practiceHistory, setPracticeHistory] = useState([]);
  const [practiceSessions, setPracticeSessions] = useState({});
  const [practiceResults, setPracticeResults] = useState({});
  const [paywallState, setPaywallState] = useState({ open: false, reason: 'upgrade', defaultPlanId: 'pro_400' });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  const addToast = useCallback((message, options = {}) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, ...options }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, options.duration || 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const syncStudentFromIntake = useCallback((intake, extraUser = null) => {
    const rawName = intake?.personal?.name?.trim() || extraUser?.name?.trim() || '';
    const initials = rawName
      ? rawName
          .split(/\s+/)
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()
      : 'ST';
    const firstEdu = intake?.education?.[0] || {};
    const skills = Array.from(
      new Set([...(intake?.skills?.technical || []), ...(intake?.skills?.soft || [])])
    );

    setStudent((prev) => ({
      ...prev,
      name: rawName || prev.name || 'Student',
      initials,
      headline: firstEdu.degree?.trim() || 'JobReady Member',
      college: firstEdu.college?.trim() || prev.college || '',
      location: intake?.personal?.city?.trim() || prev.location || '',
      targetRole: intake?.target?.role?.trim() || prev.targetRole || '',
      email: intake?.personal?.email?.trim() || extraUser?.email || prev.email || '',
      phone: intake?.personal?.phone?.trim() || prev.phone || '',
      github: intake?.personal?.github?.trim() || prev.github || '',
      linkedin: intake?.personal?.linkedin?.trim() || prev.linkedin || '',
      portfolio: intake?.personal?.portfolio?.trim() || prev.portfolio || '',
      cgpa: firstEdu.cgpa?.trim() || prev.cgpa || '',
      photoUrl: extraUser?.photoUrl || prev.photoUrl || '',
      skills: skills.length > 0 ? skills : prev.skills,
    }));
  }, []);

  const refreshStudentData = useCallback(async () => {
    try {
      const [dash, batches, postersRes] = await Promise.all([
        apiFetch('/api/student/dashboard'),
        apiFetch('/api/jobs/batches'),
        apiFetch('/api/posters').catch(() => ({ posters: [] })),
      ]);

      // Keep editor drafts isolated when a browser is shared by students.
      try {
        const ownerKey='jr.resume.owner';
        if (localStorage.getItem(ownerKey)!==dash.user.id) {
          clearLocalResumeDrafts();
          localStorage.setItem(ownerKey,dash.user.id);
        }
      } catch { /* Storage may be unavailable in private windows. */ }
      setStudentDashboard(dash);
      setBatchJobsData({
        adminPicks: batches.adminPicks || [],
        sampleJob: batches.sampleJob || null,
        applications: batches.applications || [],
      });

      const dbPosters = (postersRes?.posters || []).map((p) => ({
        id: `poster-${p.id}`,
        author: 'JobReady Admin',
        authorRole: 'Placement Update',
        avatarInitials: 'JR',
        avatarBg: '#0A66C2',
        badge: 'Verified',
        category: p.category || 'Hiring',
        timeAgo: p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'Just now',
        jobId: null,
        imageUrl: p.imageUrl || '',
        ctaLabel: p.ctaLabel || '',
        ctaRoute: p.ctaRoute || '/jobs',
        visual: {
          tag: p.tag || 'ANNOUNCEMENT',
          headline: p.headline,
          subhead: p.subhead || '',
          stat: 'Announcement',
          bgFrom: p.bgFrom || '#0A66C2',
          bgTo: p.bgTo || '#064584',
        },
        caption: p.caption || p.subhead || p.headline,
        likes: Number(p.likes||0),
        liked: Boolean(p.liked),
        saved: false,
        comments: [],
      }));

      setPosts(dbPosters);
      setPracticeHistory(dash.practiceHistory || []);

      const appMap = {};
      for (const app of batches.applications || []) {
        if(app.source==='demo' || app.source==='ai_sample' || app.status==='demo')continue;
        appMap[app.job_id] = {
          appliedAt: new Date(app.created_at).toLocaleDateString(),
          status: app.status,
          note: app.note || '',
          jobTitle: app.job_title,
          company: app.company,
        };
      }
      setAppliedJobs(appMap);

      setNotifications(
        (dash?.notifications || []).map((n) => ({
          id: n.id,
          kind: n.kind,
          title: n.title,
          detail: n.body || '',
          route: n.route || '/',
          unread: !n.readAt,
          time: n.createdAt ? new Date(n.createdAt).toLocaleDateString() : 'Just now',
        }))
      );

      if (dash?.profile?.intake) {
        syncStudentFromIntake(dash.profile.intake, dash.user);
        try {
          localStorage.setItem(STORAGE_KEYS.INTAKE, JSON.stringify(dash.profile.intake));
        } catch {
          // ignore storage errors
        }
      } else if (dash?.user) {
        syncStudentFromIntake(null, dash.user);
      }

      if (typeof dash?.profile?.atsScore === 'number') {
        setAtsScore(dash.profile.atsScore);
      }
      if (dash?.profile?.careerAim) {
        setStudent((prev) => ({ ...prev, targetRole: dash.profile.careerAim }));
      }
      if (dash?.latestTest?.score !== undefined) {
        setStudent((prev) => ({ ...prev, readinessScore: dash.latestTest.score }));
      }

      return dash;
    } catch {
      return null;
    }
  }, [syncStudentFromIntake]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await apiFetch('/api/auth/me');
        if (!active) return;
        if(me.lmsOnly)document.title='Learning workspace';
        if(me.lmsOnly&&currentPortal()==='student'){
          window.location.replace((campusBase==='/'?'':campusBase)+'/learn');
          return;
        }
        setGoogleClientId(me.googleClientId || '');
        if (me.csrfToken) setCsrfToken(me.csrfToken);

        if (me.user) {
          setAuthUser(me.user);
          if (me.user.role === 'student') {
            const dash = await refreshStudentData();
            if (!active) return;
            // Upload alone does not complete the role selection step.
            const hasProgress = Boolean(
              dash?.aimProfile?.aimRole ||
                dash?.gapReport || dash?.profile?.aimConfirmed
            );
            if (!hasProgress) {
              clearLocalResumeDrafts();
            }
            setOnboardingDone(hasProgress);
          } else {
            setOnboardingDone(true);
          }
        }
      } catch {
        // unauthenticated
      } finally {
        if (active) setAuthLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshStudentData]);

  const applyAuthenticatedUser = useCallback(
    async (data) => {
      if (data?.csrfToken) setCsrfToken(data.csrfToken);
      const user = data?.user || null;
      setAuthUser(user);
      if (user?.role === 'student') {
        const dash = await refreshStudentData();
        const hasProgress = Boolean(
          dash?.aimProfile?.aimRole ||
            dash?.gapReport || dash?.profile?.aimConfirmed
        );
        if (!hasProgress) {
          clearLocalResumeDrafts();
        }
        setOnboardingDone(hasProgress);
        addToast(`Signed in as ${user.email}`, { type: 'success' });
        return { user, hasProgress };
      }
      setOnboardingDone(true);
      addToast(`Signed in as ${user?.email}`, { type: 'success' });
      return { user, hasProgress: true };
    },
    [addToast, refreshStudentData]
  );

  const loginWithPassword = useCallback(
    async ({ email, password }) => {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      return applyAuthenticatedUser(data);
    },
    [applyAuthenticatedUser]
  );

  const registerWithPassword = useCallback(
    async ({ email, password, name }) => {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, name }),
      });
      return applyAuthenticatedUser(data);
    },
    [applyAuthenticatedUser]
  );

  const loginAdminBackup = useCallback(
    async ({ email, password }) => {
      const data = await apiFetch('/api/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      return applyAuthenticatedUser(data);
    },
    [applyAuthenticatedUser]
  );

  const completeGoogleLogin = useCallback(
    async (data) => {
      return applyAuthenticatedUser(data);
    },
    [applyAuthenticatedUser]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network issues
    }
    setAuthUser(null);
    setStudentDashboard(null);
    setPosts([]);
    setPracticeHistory([]);
    setPracticeSessions({});
    setPracticeResults({});
    setBatchJobsData({adminPicks:[],applications:[],sampleJob:null});
    setNotifications([]);
    setOnboardingDone(false);
    setStudent(EMPTY_STUDENT);
    setAtsScore(null);
    setAppliedJobs({});
    setCsrfToken('');
    if(currentPortal()==='student')clearLocalResumeDrafts();
    addToast('Signed out');
  }, [addToast]);

  const completeOnboarding = useCallback(async () => {
    const dash = await refreshStudentData();
    if (!dash) throw new Error('Could not open your dashboard. Refresh to retry.');
    setOnboardingDone(true);
  }, [refreshStudentData]);

  const resetOnboarding = useCallback(() => {
    setOnboardingDone(false);
  }, []);

  const toggleTask = useCallback((taskId) => {
    setStudent((prev) => ({
      ...prev,
      todayTasks: prev.todayTasks.map((t) =>
        t.id === taskId ? { ...t, done: !t.done } : t
      ),
    }));
  }, []);

  const togglePlanItem = useCallback((planId) => {
    setStudent((prev) => ({
      ...prev,
      planItems: prev.planItems.map((p) =>
        p.id === planId ? { ...p, done: !p.done } : p
      ),
    }));
  }, []);

  const addPlanActions = useCallback((actions) => {
    setStudent((prev) => {
      const existingTitles = new Set(prev.planItems.map((p) => p.title));
      const nextItems = actions
        .filter((a) => !existingTitles.has(a))
        .map((title, idx) => ({
          id: `plan-${Date.now()}-${idx}`,
          day: `Day ${prev.programDay + idx + 1}`,
          title,
          done: false,
        }));
      return {
        ...prev,
        planItems: [...prev.planItems, ...nextItems],
      };
    });
  }, []);

  const togglePostLike = useCallback(async (postId,liked) => {
    const result=await apiFetch('/api/student/posters/like',{method:'POST',
      body:JSON.stringify({id:postId.replace(/^poster-/,''),liked})});
    setPosts(prev=>prev.map(p=>p.id===postId?{...p,liked:result.liked,likes:result.likes}:p));
  }, []);

  const togglePostSave = useCallback((postId) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, saved: !p.saved } : p))
    );
  }, []);

  const addPostComment = useCallback(
    (postId, text) => {
      if (!text.trim()) return;
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: [
                  ...p.comments,
                  {
                    id: `c-${Date.now()}`,
                    author: student.name,
                    time: 'Just now',
                    text: text.trim(),
                  },
                ],
              }
            : p
        )
      );
    },
    [student.name]
  );

  const publishPresenterPost = useCallback(
    ({ headline, caption, category }) => {
      const postId = `post-${Date.now()}`;
      const newPost = {
        id: postId,
        author: 'SkillFlow Career Desk',
        authorRole: 'Placement Research Team',
        avatarInitials: 'SF',
        avatarBg: '#0A66C2',
        badge: 'Posted by SkillFlow team',
        category: category || 'Hiring',
        timeAgo: 'Just now',
        visual: {
          tag: (category || 'UPDATE').toUpperCase(),
          headline: headline.trim(),
          subhead: caption.trim().slice(0, 140),
          stat: 'SkillFlow Daily Brief',
          bgFrom: '#0A66C2',
          bgTo: '#064584',
        },
        caption: caption.trim(),
        likes: 1,
        liked: false,
        saved: false,
        comments: [],
      };
      setPosts((prev) => [newPost, ...prev]);
      addToast('Post published to student feed', { type: 'success' });
    },
    [addToast]
  );

  const toggleSaveJob = useCallback((jobId) => {
    setSavedJobIds((prev) =>
      prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId]
    );
  }, []);

  const applyToJob = useCallback(
    async (job, note = '') => {
      const jobObj =
        typeof job === 'string'
          ? { id: job, title: 'Job Application', company: 'JobReady', source: 'real' }
          : job;
      const data = await apiFetch('/api/jobs/apply', {
        method: 'POST',
        body: JSON.stringify({
          jobId: jobObj.id,
          jobTitle: jobObj.title,
          company: jobObj.company,
          location: jobObj.location || '',
          applyUrl: jobObj.applyUrl || '',
          source: jobObj.source || 'real',
          status: jobObj.source === 'demo' ? 'demo' : 'applied',
          note,
        }),
      });
      await refreshStudentData();
      addToast(
        jobObj.source === 'demo'
          ? 'Demo application saved to your tracker'
          : 'Application saved to your tracker',
        { type: 'success' }
      );
      return data.application;
    },
    [addToast, refreshStudentData]
  );

  const withdrawApplication = useCallback((jobId) => {
    setAppliedJobs((prev) => {
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    try {
      await apiFetch('/api/student/notifications/read-all', { method: 'POST', body: '{}' });
    } catch {
      // non-blocking
    }
  }, []);

  const markNotificationRead = useCallback(async (id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
    );
    try {
      await apiFetch('/api/student/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ id }),
      });
    } catch {
      // non-blocking
    }
  }, []);

  const markConversationRead = useCallback((convId) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, unread: 0 } : c))
    );
  }, []);

  const addPracticeAttempt = useCallback((attempt) => {
    setPracticeHistory((prev) => [attempt, ...prev.filter(row=>row.id!==attempt.id)]);
  }, []);

  const incrementResumesGenerated = useCallback(() => {
    setResumesGenerated((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(STORAGE_KEYS.RESUMES_GENERATED, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const openUpgradeModal = useCallback((reason = 'upgrade', defaultPlanId = null) => {
    setPaywallState({
      open: true,
      reason,
      defaultPlanId:
        defaultPlanId ||
        (reason === 'weak_point_practice' || reason === 'weekly_report' || reason === 'new_demands'
          ? 'growth_300'
          : 'pro_400'),
    });
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setPaywallState((prev) => ({ ...prev, open: false }));
  }, []);

  const activateSubscription = useCallback(
    async (receipt) => {
      await refreshStudentData();
      addToast(
        `${receipt?.planName || 'Plan'} activated (₹${receipt?.amountInr || ''}/mo)!`,
        { type: 'success' }
      );
    },
    [addToast, refreshStudentData]
  );

  const serverQuota = studentDashboard?.resumeQuota || null;
  const subscription = studentDashboard?.subscription || {
    planId: 'free',
    planName: 'Free Starter',
    priceInr: 0,
    status: 'free',
    entitlements: {
      atsScoreDetection: true,
      resumeGuide: true,
      dreamRoleWeakPoints: true,
      weakPointPractice: false,
      weeklyReport: false,
      newDemandsAndRoles: false,
      testBasedWeeklyReport: false,
      studyGuide: false,
      bestProgramSuggestion: false,
      aiAssistant: false,
    },
  };
  const jobApplyQuota = studentDashboard?.jobApplyQuota || {
    limit: 2,
    used: 0,
    remaining: 2,
    planId: subscription.planId,
    planName: subscription.planName,
  };
  const isUnlimitedResumes = Boolean(
    serverQuota?.unlimited || authUser?.role === 'admin' || authUser?.role === 'super_admin'
  );
  const freeResumesLeft = isUnlimitedResumes
    ? 999
    : typeof serverQuota?.remaining === 'number'
      ? serverQuota.remaining
      : Math.max(0, FREE_RESUME_LIMIT - resumesGenerated);

  const value = {
    darkMode,
    setDarkMode,
    presenterMode,
    setPresenterMode,
    authUser,
    authLoading,
    googleClientId,
    loginWithPassword,
    registerWithPassword,
    loginAdminBackup,
    completeGoogleLogin,
    logout,
    logoutDummy: logout,
    onboardingDone,
    completeOnboarding,
    resetOnboarding,
    student,
    setStudent,
    studentDashboard,
    refreshStudentData,
    batchJobsData,
    syncStudentFromIntake,
    toggleTask,
    togglePlanItem,
    addPlanActions,
    posts,
    togglePostLike,
    togglePostSave,
    addPostComment,
    publishPresenterPost,
    jobs,
    savedJobIds,
    appliedJobs,
    selectedJobId,
    setSelectedJobId,
    toggleSaveJob,
    applyToJob,
    withdrawApplication,
    resumeFiles,
    setResumeFiles,
    atsScore,
    setAtsScore,
    resumesGenerated,
    freeResumesLeft,
    resumeQuota: serverQuota,
    jobApplyQuota,
    subscription,
    planId: subscription.planId,
    entitlements: subscription.entitlements || {},
    paywallState,
    openUpgradeModal,
    closeUpgradeModal,
    activateSubscription,
    isSubscribed: isUnlimitedResumes,
    incrementResumesGenerated,
    conversations,
    setConversations,
    activeConversationId,
    setActiveConversationId,
    markConversationRead,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    toasts,
    addToast,
    dismissToast,
    practiceHistory,
    practiceSessions, setPracticeSessions, practiceResults, setPracticeResults,
    addPracticeAttempt,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
