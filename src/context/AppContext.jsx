import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  INITIAL_POSTS,
  INITIAL_JOBS,
  INITIAL_CONVERSATIONS,
  INITIAL_APPLIED_JOBS,
  INITIAL_PRACTICE_HISTORY,
} from '../../data/mock.js';

import { FREE_RESUME_LIMIT } from '../types/resumeSchema.js';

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
  ONBOARDING_DONE: 'jobready_onboarding_done',
  DUMMY_AUTH: 'jobready_dummy_auth_v1',
  DASHBOARD_AUTH: 'jobready_dashboard_auth_v2',
  INTAKE: 'jobready_resume_intake_v3',
};

function consumeDashboardReachedAuth() {
  try {
    localStorage.removeItem(STORAGE_KEYS.DUMMY_AUTH);
    localStorage.removeItem(STORAGE_KEYS.ONBOARDING_DONE);
    const raw = localStorage.getItem(STORAGE_KEYS.DASHBOARD_AUTH);
    if (!raw) return null;
    localStorage.removeItem(STORAGE_KEYS.DASHBOARD_AUTH);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const INITIAL_AUTH_ON_LOAD = consumeDashboardReachedAuth();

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
  const [authUser, setAuthUser] = useState(INITIAL_AUTH_ON_LOAD);
  // Always start false on every page load/refresh so the initial onboarding popup appears after refresh
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [student, setStudent] = useState(EMPTY_STUDENT);
  const [posts, setPosts] = useState(INITIAL_POSTS);
  const [jobs, setJobs] = useState(INITIAL_JOBS);
  const [savedJobIds, setSavedJobIds] = useState([]);
  const [appliedJobs, setAppliedJobs] = useState(INITIAL_APPLIED_JOBS);
  const [selectedJobId, setSelectedJobId] = useState(INITIAL_JOBS[0].id);

  const [resumeFiles, setResumeFiles] = useState({});
  const [atsScore, setAtsScore] = useState(null);
  const [resumesGenerated, setResumesGenerated] = useState(readStoredCount);
  const [bonusCredits] = useState(readStoredBonusCredits);
  const [subscription, setSubscription] = useState(readStoredSubscription);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallReason, setPaywallReason] = useState('resume_limit');

  const [conversations, setConversations] = useState(INITIAL_CONVERSATIONS);
  const [activeConversationId, setActiveConversationId] = useState('job-alerts');
  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [practiceHistory, setPracticeHistory] = useState(INITIAL_PRACTICE_HISTORY);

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

  const togglePostLike = useCallback((postId) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, liked: !p.liked, likes: p.liked ? p.likes - 1 : p.likes + 1 }
          : p
      )
    );
  }, []);

  const togglePostSave = useCallback((postId) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, saved: !p.saved } : p))
    );
  }, []);

  const addPostComment = useCallback((postId, text) => {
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
  }, [student.name]);

  const publishPresenterPost = useCallback(
    ({ headline, caption, category, jobLink, isAI, company, location }) => {
      const postId = `post-${Date.now()}`;
      let linkedJobId = null;

      if (category === 'Hiring' || (jobLink && jobLink.trim())) {
        linkedJobId = `job-${Date.now()}`;
        const compName = company?.trim() || 'Veda Systems';
        const initials = compName
          .split(' ')
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        const newJob = {
          id: linkedJobId,
          driveCode: `JR-DRV-${Math.floor(200 + Math.random() * 700)}`,
          title: headline.trim(),
          company: compName,
          companyInitials: initials,
          companyColor: '#0A66C2',
          location: location?.trim() || 'Bengaluru, Karnataka',
          postedTime: 'Just now',
          postedDays: 0,
          deadline: 'Dec 30, 2026',
          experienceLevel: 'Entry level',
          jobType: 'Full-time',
          remote: 'Hybrid',
          easyApply: true,
          portalHosted: true,
          applicants: 1,
          salary: 'INR 7.0 - 9.0 LPA',
          eligibility: 'B.Tech / B.E. • Min 6.5 CGPA • 2026 / 2027 Batch',
          minCgpa: 6.5,
          hiringStages: ['Applied', 'Shortlisted', 'Online Assessment', 'Technical Interview', 'Offer'],
          about: caption.trim(),
          responsibilities: [
            'Collaborate with product engineering squads to ship production features.',
            'Write clean, well-tested code and participate in peer reviews.',
          ],
          requiredSkills: ['JavaScript', 'React', 'Node.js', 'SQL', 'Git', 'REST APIs'],
        };
        setJobs((prev) => [newJob, ...prev]);

        // Add notification
        setNotifications((prev) => [
          {
            id: `n-${Date.now()}`,
            title: `New job: ${newJob.title}`,
            detail: `${newJob.company} - ${newJob.location}`,
            time: 'Just now',
            unread: true,
            route: '/jobs',
            jobId: linkedJobId,
          },
          ...prev,
        ]);

        // Push to Job Alerts thread in Messages with new-message divider
        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== 'job-alerts') return conv;
            return {
              ...conv,
              unread: conv.unread + 1,
              lastTime: 'Just now',
              messages: [
                ...conv.messages,
                { id: `div-${Date.now()}`, type: 'divider', label: 'New messages' },
                {
                  id: `msg-${Date.now()}`,
                  sender: 'them',
                  type: 'job_card',
                  jobId: linkedJobId,
                  title: newJob.title,
                  company: newJob.company,
                  companyInitials: newJob.companyInitials,
                  companyColor: newJob.companyColor,
                  location: newJob.location,
                  matchPercent: 83,
                  time: 'Just now',
                },
              ],
            };
          })
        );

        addToast('New job posted, Apply now', {
          type: 'job',
          actionLabel: 'View job',
          actionRoute: '/jobs',
          jobId: linkedJobId,
        });
      } else {
        addToast('Post published to student feed', { type: 'success' });
      }

      const newPost = {
        id: postId,
        author: isAI ? 'SkillFlow AI Coach' : 'SkillFlow Career Desk',
        authorRole: isAI ? 'AI Content Assistant' : 'Placement Research Team',
        avatarInitials: isAI ? 'AI' : 'SF',
        avatarBg: isAI ? '#4F46E5' : '#0A66C2',
        badge: isAI ? 'AI generated' : 'Posted by SkillFlow team',
        category: category || 'Hiring',
        timeAgo: 'Just now',
        jobId: linkedJobId,
        visual: {
          tag: (category || 'UPDATE').toUpperCase(),
          headline: headline.trim(),
          subhead: caption.trim().slice(0, 140),
          stat: linkedJobId ? 'Easy Apply open' : 'SkillFlow Daily Brief',
          bgFrom: category === 'Hiring' ? '#0A66C2' : '#191919',
          bgTo: category === 'Hiring' ? '#064584' : '#2D3136',
        },
        caption: caption.trim(),
        likes: 1,
        liked: false,
        saved: false,
        comments: [],
      };

      setPosts((prev) => [newPost, ...prev]);
    },
    [addToast]
  );

  const toggleSaveJob = useCallback((jobId) => {
    setSavedJobIds((prev) =>
      prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId]
    );
  }, []);

  const applyToJob = useCallback(
    (jobId, note) => {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const targetJob = jobs.find((j) => j.id === jobId);
      const stages = targetJob?.hiringStages || [
        'Applied',
        'Shortlisted',
        'Online Assessment',
        'Technical Interview',
        'Offer',
      ];
      const timeline = stages.map((stage, idx) => ({
        stage,
        status: idx === 0 ? 'active' : 'upcoming',
        date: idx === 0 ? `Today, ${now}` : 'Pending',
        detail:
          idx === 0
            ? 'Application & ATS_Resume.pdf submitted to placement desk'
            : 'Awaiting recruiter update',
      }));

      setAppliedJobs((prev) => ({
        ...prev,
        [jobId]: {
          appliedAt: `Today at ${now}`,
          note: note || '',
          status: stages[0] || 'Applied',
          stageIndex: 0,
          resumeName: 'ATS_Resume.pdf',
          nextAction: 'Application under initial eligibility & skill review',
          viewedByRecruiter: false,
          viewedAt: null,
          timeline,
        },
      }));
      addToast('Application submitted on JobReady Portal', { type: 'success' });
    },
    [addToast, jobs]
  );

  const withdrawApplication = useCallback(
    (jobId) => {
      setAppliedJobs((prev) => {
        const next = { ...prev };
        delete next[jobId];
        return next;
      });
      addToast('Application withdrawn from drive');
    },
    [addToast]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  const markNotificationRead = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
    );
  }, []);

  const markConversationRead = useCallback((convId) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, unread: 0 } : c))
    );
  }, []);

  const addPracticeAttempt = useCallback((attempt) => {
    setPracticeHistory((prev) => [...prev, attempt]);
    setStudent((prev) => ({
      ...prev,
      readinessScore: Math.min(99, Math.round((prev.readinessScore + attempt.score) / 2) + 2),
    }));
  }, []);

  const incrementResumesGenerated = useCallback(() => {
    setResumesGenerated((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(STORAGE_KEYS.RESUMES_GENERATED, String(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const openPaywall = useCallback((reason = 'resume_limit') => {
    setPaywallReason(reason);
    setPaywallOpen(true);
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallOpen(false);
  }, []);

  const activateSubscription = useCallback(
    (receipt) => {
      const nextSub = {
        active: true,
        planId: receipt.planId,
        planName: receipt.planName,
        paymentId: receipt.paymentId,
        subscribedAt: receipt.subscribedAt,
      };
      setSubscription(nextSub);
      try {
        localStorage.setItem(STORAGE_KEYS.SUBSCRIPTION, JSON.stringify(nextSub));
      } catch {
        // ignore storage quota errors
      }
      setPaywallOpen(false);
      addToast(`Subscribed to ${receipt.planName}! Unlimited resumes & Jobs unlocked.`, {
        type: 'success',
      });
    },
    [addToast]
  );

  const syncStudentFromIntake = useCallback((intake) => {
    if (!intake) return;
    const rawName = intake.personal?.name?.trim() || '';
    const initials = rawName
      ? rawName
          .split(/\s+/)
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()
      : 'ST';
    const firstEdu = intake.education?.[0] || {};
    const skills = Array.from(
      new Set([...(intake.skills?.technical || []), ...(intake.skills?.soft || [])])
    );

    setStudent((prev) => ({
      ...prev,
      name: rawName || 'Student',
      initials,
      headline: firstEdu.degree?.trim() || 'JobReady Member',
      college: firstEdu.college?.trim() || '',
      location: intake.personal?.city?.trim() || '',
      targetRole: intake.target?.role?.trim() || '',
      email: intake.personal?.email?.trim() || '',
      phone: intake.personal?.phone?.trim() || '',
      github: intake.personal?.github?.trim() || '',
      linkedin: intake.personal?.linkedin?.trim() || '',
      portfolio: intake.personal?.portfolio?.trim() || '',
      cgpa: firstEdu.cgpa?.trim() || '',
      skills,
    }));
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.ONBOARDING_DONE);
      const raw = localStorage.getItem(STORAGE_KEYS.INTAKE);
      if (raw) {
        syncStudentFromIntake(JSON.parse(raw));
      }
    } catch {
      // ignore storage errors
    }
  }, [syncStudentFromIntake]);

  const loginDummy = useCallback(
    ({ email, name, provider = 'credentials' }) => {
      const cleanEmail = String(email || '').trim() || 'student@jobready.in';
      const fallbackName = cleanEmail.split('@')[0] || 'Student';
      const cleanName = String(name || '').trim() || fallbackName;
      const user = {
        email: cleanEmail,
        name: cleanName,
        provider,
        signedInAt: new Date().toISOString(),
      };
      setAuthUser(user);
      setOnboardingDone(false);
      // Do not persist auth across page refreshes until the user reaches the dashboard
      try {
        localStorage.removeItem(STORAGE_KEYS.DASHBOARD_AUTH);
      } catch {
        // ignore storage errors
      }
      setStudent((prev) => ({
        ...prev,
        email: prev.email || cleanEmail,
        name: prev.name === 'Student' ? cleanName : prev.name,
      }));
      addToast(`Signed in as ${cleanEmail}`, { type: 'success' });
    },
    [addToast]
  );

  const logoutDummy = useCallback(() => {
    setAuthUser(null);
    setOnboardingDone(false);
    try {
      localStorage.removeItem(STORAGE_KEYS.DUMMY_AUTH);
      localStorage.removeItem(STORAGE_KEYS.DASHBOARD_AUTH);
      localStorage.removeItem(STORAGE_KEYS.ONBOARDING_DONE);
    } catch {
      // ignore storage errors
    }
    addToast('Signed out');
  }, [addToast]);

  const completeOnboarding = useCallback(() => {
    setOnboardingDone(true);
    if (authUser) {
      try {
        localStorage.setItem(STORAGE_KEYS.DASHBOARD_AUTH, JSON.stringify(authUser));
      } catch {
        // ignore storage errors
      }
    }
  }, [authUser]);

  const resetOnboarding = useCallback(() => {
    setOnboardingDone(false);
    try {
      localStorage.removeItem(STORAGE_KEYS.ONBOARDING_DONE);
    } catch {
      // ignore storage errors
    }
  }, []);

  const isSubscribed = Boolean(subscription?.active);
  const freeResumesLeft = Math.max(0, FREE_RESUME_LIMIT + bonusCredits - resumesGenerated);

  const value = {
    darkMode,
    setDarkMode,
    presenterMode,
    setPresenterMode,
    authUser,
    loginDummy,
    logoutDummy,
    onboardingDone,
    completeOnboarding,
    resetOnboarding,
    student,
    setStudent,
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
    incrementResumesGenerated,
    subscription,
    isSubscribed,
    paywallOpen,
    paywallReason,
    openPaywall,
    closePaywall,
    activateSubscription,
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
    addPracticeAttempt,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
