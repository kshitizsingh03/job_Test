import {useSteps} from '../useSteps.js';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  FileText,
  BarChart3,
  History,
  PenLine,
  Loader2,
  AlertCircle,
  X,
  RefreshCw,
  Sparkles,
  ArrowLeft,
  Eye,
  BookOpen,
  AlertTriangle,
  Crown,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import {
  createEmptyIntakeData,
  buildDraftResumeFromIntake,
  validateFullIntake,
  INTAKE_STEPS,
} from '../types/resumeSchema.js';
import {
  generateResumeWithAI,
  scoreResumeLocally,
  importResumePdf,
  fixResumeIssueApi,
} from '../services/resumeApi.js';
import IntakeForm from '../components/resume/IntakeForm.jsx';
import ResumePreview from '../components/resume/ResumePreview.jsx';
import AtsScoreCard, { MAX_AI_FIXES_PER_VERSION } from '../components/resume/AtsScoreCard.jsx';
import VersionHistory from '../components/resume/VersionHistory.jsx';
import GeneratedSourceEditor from '../components/resume/GeneratedSourceEditor.jsx';
import MissingContentModal from '../components/resume/MissingContentModal.jsx';
import ResumeAnalysisModal from '../components/student/ResumeAnalysisModal.jsx';
import { TextShimmer } from '../components/ui/text-shimmer.tsx';
import { apiFetch } from '../services/apiClient.js';

const STORAGE_KEYS = {
  INTAKE: 'jobready_resume_intake_v3',
  LEGACY_INTAKE: 'jobready_resume_intake_v1',
  LEGACY_INTAKE_V2: 'jobready_resume_intake_v2',
  VERSIONS: 'jobready_resume_versions_v2',
  ACTIVE_VERSION: 'jobready_resume_active_version_v2',
  LEGACY_VERSIONS: 'jobready_resume_versions_v1',
  LEGACY_ACTIVE_VERSION: 'jobready_resume_active_version_v1',
};

const LOADING_MESSAGES = [
  'Analyzing your profile...',
  'Drafting ATS-friendly resume...',
  'Running ATS score check...',
  'Optimizing for ATS (pass 2)...',
  'Finalizing one-page layout...',
];

function loadSavedIntake() {
  try {
    localStorage.removeItem(STORAGE_KEYS.LEGACY_INTAKE);
    localStorage.removeItem(STORAGE_KEYS.LEGACY_INTAKE_V2);
    const raw = localStorage.getItem(STORAGE_KEYS.INTAKE);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return createEmptyIntakeData();
}

function loadSavedVersions() {
  try {
    localStorage.removeItem(STORAGE_KEYS.LEGACY_VERSIONS);
    localStorage.removeItem(STORAGE_KEYS.LEGACY_ACTIVE_VERSION);
    const raw = localStorage.getItem(STORAGE_KEYS.VERSIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export default function ResumePage() {
  const {
    setAtsScore,
    syncStudentFromIntake,
    studentDashboard,
    refreshStudentData,
    freeResumesLeft,
    resumeQuota,
    subscription,
    openUpgradeModal,
    incrementResumesGenerated,
    isSubscribed,
    addToast,
  } = useApp();

  const [showResumeGuide, setShowResumeGuide] = useState(false);

  const [viewMode, setViewMode] = useState('build'); // 'landing' | 'view' | 'build' | 'edit'
  const [showAiChanges, setShowAiChanges] = useState(false);

  const [intake, setIntake] = useState(loadSavedIntake);
  const [versions, setVersions] = useState(loadSavedVersions);
  const [activeVersionId, setActiveVersionId] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.ACTIVE_VERSION) || null;
    } catch {
      return null;
    }
  });

  const navigate = useNavigate();
  const {params,change,back}=useSteps();
  const stepIndex=Math.min(INTAKE_STEPS.length-1,Math.max(0,parseInt(params.get('step'),10)||0));
  const setStepIndex=value=>change({step:value,panel:'intake'});
  const [missingPopup, setMissingPopup] = useState({
    open: false,
    atsScore: 0,
    missingProject: false,
    missingCertificate: false,
  });
  const [analysisModal, setAnalysisModal] = useState({ open: false, data: null });
  const leftTab=params.get('panel')||'intake';
  const setLeftTab=panel=>{if(panel!==leftTab)change({panel})}; // 'intake' | 'ats' | 'edit' | 'history'
  const mobilePane=params.get('pane')||'builder';
  const setMobilePane=pane=>change({pane}); // 'builder' | 'preview'
  const [zoom, setZoom] = useState(95);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generateProgress, setGenerateProgress] = useState(0);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importError, setImportError] = useState('');
  const [importedFields, setImportedFields] = useState([]);
  const [pendingImportTokens, setPendingImportTokens] = useState(0);

  const [fixingIssueId, setFixingIssueId] = useState(null);
  const [undoSnapshot, setUndoSnapshot] = useState(null);
  const [lastFixDelta, setLastFixDelta] = useState(null);

  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [errorBanner, setErrorBanner] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);

  // Persist intake form to localStorage & sync real profile/skills with Jobs & Header
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.INTAKE, JSON.stringify(intake));
    } catch {
      // ignore storage quota errors
    }
    syncStudentFromIntake(intake);
  }, [intake, syncStudentFromIntake]);

  // Persist version history
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VERSIONS, JSON.stringify(versions));
    } catch {
      // ignore storage quota errors
    }
  }, [versions]);

  useEffect(() => {
    try {
      if (activeVersionId) {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_VERSION, activeVersionId);
      } else {
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_VERSION);
      }
    } catch {
      // ignore
    }
  }, [activeVersionId]);

  // Smooth % progress for PDF import & resume generation
  useEffect(() => {
    if (!isImporting) {
      setImportProgress(0);
      return;
    }
    setImportProgress(15);
    const t1 = setTimeout(() => setImportProgress((p) => (p < 42 ? 42 : p)), 450);
    const t2 = setTimeout(() => setImportProgress((p) => (p < 74 ? 74 : p)), 1300);
    const t3 = setTimeout(() => setImportProgress((p) => (p < 90 ? 90 : p)), 2600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [isImporting]);

  useEffect(() => {
    if (!isGenerating) {
      setGenerateProgress(0);
      setLoadingMsgIdx(0);
      return;
    }
    setGenerateProgress(18);
    const t1 = setTimeout(() => setGenerateProgress((p) => (p < 46 ? 46 : p)), 600);
    const t2 = setTimeout(() => setGenerateProgress((p) => (p < 74 ? 74 : p)), 1800);
    const t3 = setTimeout(() => setGenerateProgress((p) => (p < 92 ? 92 : p)), 3500);
    const timer = setInterval(() => {
      setLoadingMsgIdx((i) => Math.min(LOADING_MESSAGES.length - 1, i + 1));
    }, 1800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearInterval(timer);
    };
  }, [isGenerating]);

  // 10-second rate-limit cooldown countdown
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSec]);

  const activeVersion = useMemo(
    () => versions.find((v) => v.id === activeVersionId) || null,
    [versions, activeVersionId]
  );

  const draftPreview = useMemo(() => buildDraftResumeFromIntake(intake), [intake]);

  const displayedResume = activeVersion ? activeVersion.resume : draftPreview;
  const displayedPersonal = activeVersion?.personal || intake.personal;
  const displayedAtsReport = activeVersion?.atsReport || null;

  useEffect(() => {
    if (displayedAtsReport?.score) {
      setAtsScore(displayedAtsReport.score);
    }
  }, [displayedAtsReport, setAtsScore]);

  const handleImportPdf = async (file) => {
    setImportError('');
    setErrorBanner('');
    setIsImporting(true);
    try {
      const result = await importResumePdf(file);
      setImportProgress(95);
      setIntake(result.intake);
      syncStudentFromIntake(result.intake);
      setImportedFields(result.importedFields || []);
      setPendingImportTokens((prev) => prev + (result.meta?.tokenLog?.importTokens || 0));
      setActiveVersionId(null);

      try {
        const analysis = await apiFetch('/api/student/analyze-resume', {
          method: 'POST',
          body: JSON.stringify({ intake: result.intake }),
        });
        setAnalysisModal({ open: true, data: analysis });
      } catch {
        // non-blocking AI gap analysis
      }

      setImportProgress(100);
      await refreshStudentData();
      addToast('Resume imported & analyzed! Review AI suggestions.', {
        type: 'success',
      });
    } catch (err) {
      setImportError(err?.message || "We couldn't read this PDF. Please fill the form manually.");
    } finally {
      setIsImporting(false);
    }
  };

  const handleGenerate = async () => {
    setErrorBanner('');

    if (!isSubscribed && freeResumesLeft <= 0) {
      setErrorBanner('You have reached your resume limit. Upgrade your plan to continue.');
      openUpgradeModal('resume_limit');
      return;
    }

    if (cooldownSec > 0) {
      setErrorBanner(`Please wait ${cooldownSec}s before generating again.`);
      return;
    }

    const validationErr = validateFullIntake(intake);
    if (validationErr) {
      const idx = INTAKE_STEPS.findIndex((s) => s.id === validationErr.stepId);
      if (idx >= 0) setStepIndex(idx);
      setErrorBanner(validationErr.message);
      return;
    }

    // Reject gibberish / junk project inputs inline before calling AI
    const nonEmptyProjects = (intake.projects || []).filter(
      (p) => p?.title?.trim() || p?.description?.trim()
    );
    for (let i = 0; i < nonEmptyProjects.length; i++) {
      const p = nonEmptyProjects[i];
      const title = String(p.title || '').trim();
      const desc = String(p.description || '').trim();
      const looksJunk = (s) =>
        s.length < 3 || /^(.)\1{3,}$/i.test(s) || (/^[a-zA-Z]{5,}$/.test(s) && !/[aeiouy]/i.test(s));
      if (!title || looksJunk(title)) {
        setStepIndex(INTAKE_STEPS.findIndex((s) => s.id === 'projects'));
        setErrorBanner(
          `Project ${i + 1} title "${title}" looks too short or unclear. Enter a real title or remove the empty project.`
        );
        return;
      }
      if (desc.length < 10 || looksJunk(desc)) {
        setStepIndex(INTAKE_STEPS.findIndex((s) => s.id === 'projects'));
        setErrorBanner(
          `Project "${title}" description is too short. Write at least 1 clear sentence describing what you built.`
        );
        return;
      }
    }

    setIsGenerating(true);
    try {
      const userId = intake.personal.email?.trim() || 'student-local';
      const { resume, atsReport, changesSummary, meta } = await generateResumeWithAI(intake, userId);

      const newVersion = {
        id: `ver-${Date.now()}`,
        createdAt: new Date().toISOString(),
        targetRole: intake.target.role,
        personal: { ...intake.personal },
        intakeSnapshot: JSON.parse(JSON.stringify(intake)),
        resume,
        changesSummary: changesSummary || [],
        atsReport,
        model: meta?.model || '',
        fixCount: 0,
        tokenLog: {
          importTokens: pendingImportTokens,
          generateTokens: meta?.tokenLog?.generateTokens || 0,
          fixTokens: 0,
        },
      };

      setVersions((prev) => [newVersion, ...prev].slice(0, 20));
      setActiveVersionId(newVersion.id);
      setPendingImportTokens(0);
      setUndoSnapshot(null);
      setLastFixDelta(null);
      setAtsScore(atsReport.score);
      setCooldownSec(10);
      setShowAiChanges(true);

      if (!isSubscribed) {
        incrementResumesGenerated();
      }

      setLeftTab('ats');
      await refreshStudentData();
      addToast(`ATS Resume generated! Score: ${atsReport.score}/100`, { type: 'success' });

      try {
        const analysis = await apiFetch('/api/student/analyze-resume', {
          method: 'POST',
          body: JSON.stringify({ intake, resume }),
        });
        setAnalysisModal({ open: true, data: analysis });
        refreshStudentData();
      } catch {
        const hasMissingProject =
          (resume?.projects || []).length < 2 ||
          (atsReport?.issues || []).some((iss) => iss.id === 'missing_project');
        const hasMissingCertificate =
          (resume?.certifications || []).length === 0 ||
          (atsReport?.issues || []).some((iss) => iss.id === 'missing_certificate');

        if (hasMissingProject || hasMissingCertificate) {
          setMissingPopup({
            open: true,
            atsScore: atsReport?.score ?? 0,
            missingProject: hasMissingProject,
            missingCertificate: hasMissingCertificate,
          });
        }
      }
    } catch (err) {
      if (err?.retryAfterSec) {
        setCooldownSec(err.retryAfterSec);
      }
      setErrorBanner(err?.message || 'Failed to generate resume. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFixIssue = async (issue, userInput = '') => {
    if (!activeVersion) return;
    const currentFixCount = activeVersion.fixCount || 0;
    if (issue.kind !== 'deterministic' && currentFixCount >= MAX_AI_FIXES_PER_VERSION) {
      setErrorBanner('Maximum AI fix limit reached for this resume version.');
      return;
    }

    setErrorBanner('');
    setFixingIssueId(issue.id);

    const beforeScore = activeVersion.atsReport?.score ?? 0;
    const snapshot = {
      versionId: activeVersion.id,
      resume: JSON.parse(JSON.stringify(activeVersion.resume)),
      atsReport: JSON.parse(JSON.stringify(activeVersion.atsReport)),
      fixCount: currentFixCount,
      tokenLog: { ...(activeVersion.tokenLog || {}) },
    };

    try {
      const userId = intake.personal.email?.trim() || 'student-local';
      const { resume: updatedResume, atsReport: updatedReport, meta } =
        await fixResumeIssueApi({
          resume: activeVersion.resume,
          intake: activeVersion.intakeSnapshot || intake,
          issueId: issue.id,
          userInput,
          userId,
        });

      const addedFixTokens = meta?.tokenLog?.fixTokens || 0;
      const nextFixCount =
        issue.kind === 'deterministic' ? currentFixCount : currentFixCount + 1;

      setUndoSnapshot(snapshot);
      setVersions((prev) =>
        prev.map((v) =>
          v.id === activeVersion.id
            ? {
                ...v,
                resume: updatedResume,
                atsReport: updatedReport,
                fixCount: nextFixCount,
                tokenLog: {
                  ...(v.tokenLog || {}),
                  fixTokens: (v.tokenLog?.fixTokens || 0) + addedFixTokens,
                },
              }
            : v
        )
      );
      setAtsScore(updatedReport.score);
      setLastFixDelta({
        before: beforeScore,
        after: updatedReport.score,
        label: issue.title,
      });
      addToast(`Fix applied: ATS ${beforeScore} → ${updatedReport.score}`);
    } catch (err) {
      setErrorBanner(err?.message || 'Could not apply fix. Please try again.');
    } finally {
      setFixingIssueId(null);
    }
  };

  const handleUndoFix = () => {
    if (!undoSnapshot || !activeVersion || undoSnapshot.versionId !== activeVersion.id) return;
    setVersions((prev) =>
      prev.map((v) =>
        v.id === activeVersion.id
          ? {
              ...v,
              resume: undoSnapshot.resume,
              atsReport: undoSnapshot.atsReport,
              fixCount: undoSnapshot.fixCount,
              tokenLog: undoSnapshot.tokenLog,
            }
          : v
      )
    );
    setAtsScore(undoSnapshot.atsReport?.score ?? 0);
    setUndoSnapshot(null);
    setLastFixDelta(null);
    addToast('Reverted last fix');
  };

  const handleAddCertificate = async (certText) => {
    if (!activeVersion || !certText) return;
    const beforeScore = activeVersion.atsReport?.score ?? 0;
    const snapshot = {
      versionId: activeVersion.id,
      resume: JSON.parse(JSON.stringify(activeVersion.resume)),
      atsReport: JSON.parse(JSON.stringify(activeVersion.atsReport)),
      fixCount: activeVersion.fixCount || 0,
      tokenLog: { ...(activeVersion.tokenLog || {}) },
    };

    const nextIntake = {
      ...intake,
      extras: {
        ...intake.extras,
        certifications: [...(intake.extras?.certifications || []), certText],
      },
    };
    setIntake(nextIntake);

    const existingOrder = activeVersion.resume.sectionOrder || [];
    const nextResume = {
      ...activeVersion.resume,
      certifications: [...(activeVersion.resume.certifications || []), certText],
      sectionOrder: existingOrder.includes('Certifications')
        ? existingOrder
        : [...existingOrder, 'Certifications'],
    };

    const updatedReport =
      (await scoreResumeLocally(nextResume, nextIntake)) || activeVersion.atsReport;

    setUndoSnapshot(snapshot);
    setVersions((prev) =>
      prev.map((v) =>
        v.id === activeVersion.id
          ? { ...v, resume: nextResume, atsReport: updatedReport, intakeSnapshot: nextIntake }
          : v
      )
    );
    setAtsScore(updatedReport.score);
    setLastFixDelta({
      before: beforeScore,
      after: updatedReport.score,
      label: 'Added certificate',
    });
    addToast(`Certificate added! ATS: ${beforeScore} → ${updatedReport.score}`);
  };

  const handleAddProjectFromFix = async (projDraft) => {
    if (!activeVersion || !projDraft?.title?.trim()) return;
    const beforeScore = activeVersion.atsReport?.score ?? 0;
    const snapshot = {
      versionId: activeVersion.id,
      resume: JSON.parse(JSON.stringify(activeVersion.resume)),
      atsReport: JSON.parse(JSON.stringify(activeVersion.atsReport)),
      fixCount: activeVersion.fixCount || 0,
      tokenLog: { ...(activeVersion.tokenLog || {}) },
    };

    const newIntakeProj = {
      id: `proj-${Date.now()}`,
      title: projDraft.title.trim(),
      techStack: projDraft.techStack.trim(),
      description: projDraft.description.trim(),
      link: '',
    };
    const nextIntake = {
      ...intake,
      projects: [...(intake.projects || []), newIntakeProj],
    };
    setIntake(nextIntake);

    const bullets = projDraft.description
      .split(/\n+|(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);

    const nextResume = {
      ...activeVersion.resume,
      projects: [
        ...(activeVersion.resume.projects || []),
        {
          title: newIntakeProj.title,
          techStack: newIntakeProj.techStack,
          link: '',
          bullets: bullets.length > 0 ? bullets : [newIntakeProj.description],
        },
      ],
    };

    const updatedReport =
      (await scoreResumeLocally(nextResume, nextIntake)) || activeVersion.atsReport;

    setUndoSnapshot(snapshot);
    setVersions((prev) =>
      prev.map((v) =>
        v.id === activeVersion.id
          ? { ...v, resume: nextResume, atsReport: updatedReport, intakeSnapshot: nextIntake }
          : v
      )
    );
    setAtsScore(updatedReport.score);
    setLastFixDelta({
      before: beforeScore,
      after: updatedReport.score,
      label: 'Added project',
    });
    addToast(`Project added! ATS: ${beforeScore} → ${updatedReport.score}`);
  };

  const handleUpdateGeneratedResume = (updatedResume) => {
    if (!activeVersion) return;
    setVersions((prev) =>
      prev.map((v) => (v.id === activeVersion.id ? { ...v, resume: updatedResume } : v))
    );
  };

  const handleRecalculateAts = async () => {
    if (!activeVersion) return;
    const updatedReport = await scoreResumeLocally(
      activeVersion.resume,
      activeVersion.intakeSnapshot || intake
    );
    if (updatedReport) {
      setVersions((prev) =>
        prev.map((v) =>
          v.id === activeVersion.id
            ? {
                ...v,
                atsReport: {
                  ...updatedReport,
                  initialScore: v.atsReport?.initialScore ?? updatedReport.score,
                  improved: v.atsReport?.improved ?? false,
                },
              }
            : v
        )
      );
      setAtsScore(updatedReport.score);
      addToast(`Updated ATS score: ${updatedReport.score}/100`);
    }
  };

  const handleSelectVersion = (version) => {
    setActiveVersionId(version.id);
    if (version.intakeSnapshot) {
      setIntake(version.intakeSnapshot);
    }
    setUndoSnapshot(null);
    setLastFixDelta(null);
    setLeftTab('ats');
    addToast(`Loaded version for ${version.targetRole}`);
  };

  const handleDeleteVersion = (id) => {
    setVersions((prev) => prev.filter((v) => v.id !== id));
    if (activeVersionId === id) {
      setActiveVersionId(null);
      setUndoSnapshot(null);
      setLastFixDelta(null);
    }
  };

  const handleResetToBlank = () => {
    setIntake(createEmptyIntakeData());
    setActiveVersionId(null);
    setImportedFields([]);
    setImportError('');
    setPendingImportTokens(0);
    setUndoSnapshot(null);
    setLastFixDelta(null);
    setStepIndex(0);
    setErrorBanner('');
  };

  const quotaLabel = isSubscribed
    ? `Unlimited (${subscription?.planName || 'Pro'})`
    : resumeQuota?.tier === 'paid'
      ? `${freeResumesLeft}/${resumeQuota.limit} left (${subscription?.planName || 'Monthly'})`
      : freeResumesLeft <= 0
        ? 'Free limit reached'
        : `${freeResumesLeft} free left`;

  const dreamRole =
    studentDashboard?.aimProfile?.aimRole ||
    studentDashboard?.profile?.careerAim ||
    intake?.target?.role ||
    '';
  const dreamWeakPoints = studentDashboard?.gapReport?.missingSkills || [];

  if (viewMode === 'landing') {
    return (
      <div className="max-w-5xl mx-auto px-4 lg:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Resume Studio</h1>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
              Choose what you want to do — view your ATS resume, rewrite with AI, or check how to build a high-scoring resume.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
              {quotaLabel}
            </span>
            {!isSubscribed && (
              <button
                type="button"
                onClick={() => openUpgradeModal('resume_limit')}
                className="px-3 py-1 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>Upgrade</span>
              </button>
            )}
          </div>
        </div>

        {!isSubscribed && freeResumesLeft <= 0 && (
          <div className="p-4 rounded-[12px] border border-[#0A66C2]/30 bg-[#0A66C2]/[0.05] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-[#191919] dark:text-[#E9ECEF]">
                You&apos;ve reached your current resume limit
              </div>
              <p className="text-[#65676B] dark:text-[#9AA0A6] mt-0.5">
                Upgrade to ₹150/mo (10 resumes), ₹300/mo (30 resumes + weak-point practice), or ₹400/mo (Unlimited resumes).
              </p>
            </div>
            <button
              type="button"
              onClick={() => openUpgradeModal('resume_limit')}
              className="px-4 py-2 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              <span>View Upgrade Plans</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => {
              setLeftTab('ats');
              setViewMode('view');
            }}
            className="text-left p-6 rounded-[14px] bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2] shadow-xs transition-all space-y-3 cursor-pointer"
          >
            <div className="w-11 h-11 rounded-[10px] bg-[#0A66C2]/10 text-[#0A66C2] flex items-center justify-center">
              <Eye className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold">View my resume</h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Inspect your A4 preview, ATS audit score, version history, and export PDF.
              </p>
            </div>
            <div className="text-xs font-semibold text-[#0A66C2]">
              {activeVersion ? `Latest ATS: ${activeVersion.atsReport?.score ?? '—'}/100` : 'View live draft →'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setLeftTab('intake');
              setViewMode('build');
            }}
            className="text-left p-6 rounded-[14px] bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2] shadow-xs transition-all space-y-3 cursor-pointer"
          >
            <div className="w-11 h-11 rounded-[10px] bg-[#057642]/10 text-[#057642] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold">Generate resume with AI</h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Guided builder that rewrites your bullets, groups skills, and fixes grammar cleanly.
              </p>
            </div>
            <div className="text-xs font-semibold text-[#057642]">Open AI builder →</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setLeftTab(activeVersion ? 'edit' : 'intake');
              setViewMode('edit');
            }}
            className="text-left p-6 rounded-[14px] bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2] shadow-xs transition-all space-y-3 cursor-pointer"
          >
            <div className="w-11 h-11 rounded-[10px] bg-[#F3F5F8] dark:bg-[#252A30] text-[#191919] dark:text-[#E9ECEF] flex items-center justify-center">
              <PenLine className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold">Edit my resume</h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Directly tweak any line, summary, skill group, or section on your latest resume.
              </p>
            </div>
            <div className="text-xs font-semibold text-[#65676B] dark:text-[#9AA0A6]">
              {activeVersion ? 'Edit latest version →' : 'Edit draft details →'}
            </div>
          </button>
        </div>

        {/* How to Make a High-ATS Resume Guide + Dream-Role Weak Points */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[14px] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0A66C2]" />
                <span>How to Make a High-ATS Resume</span>
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] text-[10px] font-semibold">
                Step-by-step Guide
              </span>
            </div>
            <ol className="space-y-2 text-xs text-[#191919] dark:text-[#E9ECEF] list-decimal list-inside">
              <li>
                <strong>Paste your target JD:</strong> Add keywords from the job description in Step 2 so ATS keyword match crosses 80%.
              </li>
              <li>
                <strong>Use Action + Tech + Impact bullets:</strong> Write &ldquo;Built REST API in Node.js cutting latency by 35%&rdquo; instead of &ldquo;Worked on backend&rdquo;.
              </li>
              <li>
                <strong>Keep 1-page length (180–520 words):</strong> Clean single-column layout without tables, photos, or graphics.
              </li>
              <li>
                <strong>Add 2 real projects + GitHub links:</strong> Recruiters verify stack depth via live links and metrics.
              </li>
            </ol>
          </div>

          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[14px] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>
                  Dream-Role Weak Points{dreamRole ? ` (${dreamRole})` : ''}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setShowResumeGuide((v) => !v)}
                className="text-[11px] font-semibold text-[#0A66C2] hover:underline cursor-pointer"
              >
                {showResumeGuide ? 'Hide tips' : 'Fix tips'}
              </button>
            </div>
            {dreamWeakPoints.length === 0 ? (
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Generate your resume or set your dream role on Home to detect missing skills and weak points automatically.
              </p>
            ) : (
              <div className="space-y-2">
                {dreamWeakPoints.slice(0, 4).map((wp, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-[8px] bg-[#F8FAFC] dark:bg-[#16191D] border border-[#E2E8F0] dark:border-[#2D3238] text-xs"
                  >
                    <div className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
                      {wp.skill || wp}
                    </div>
                    {(wp.howToLearn || wp.whyMatters) && (
                      <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] mt-0.5">
                        {wp.howToLearn || wp.whyMatters}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {showResumeGuide && (
              <div className="p-2.5 rounded-[8px] bg-amber-500/10 text-[11px] text-amber-900 dark:text-amber-200">
                Tip: Add any weak-point skill you learn into Step 4 (Skills) and build 1 mini-project using it before re-running ATS optimization.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem-3.5rem)] md:h-[calc(100vh-3.5rem)]">
      {/* Top Bar */}
      <div className="h-12 bg-white dark:bg-[#1B1F23] border-b border-[#E0DFDC] dark:border-[#2D3238] px-4 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => back('/resume')}
            className="px-2.5 py-1 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center gap-1 hover:border-[#0A66C2] shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#0A66C2] shrink-0" />
            <span className="text-sm font-bold tracking-tight truncate hidden sm:inline">
              Resume Studio
            </span>
          </div>

          {displayedAtsReport && (
            <span
              className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold shrink-0 border ${
                displayedAtsReport.score >= 80
                  ? 'bg-[#057642]/10 text-[#057642] border-[#057642]/25'
                  : 'bg-[#F4F2EE] dark:bg-[#252A30] text-[#191919] dark:text-[#E9ECEF] border-[#E0DFDC] dark:border-[#2D3238]'
              }`}
            >
              ATS Score: {displayedAtsReport.score}/100
            </span>
          )}

          <span className="hidden md:inline-block px-2 py-0.5 rounded-[4px] bg-[#F8FAFC] dark:bg-[#252A30] text-[#65676B] dark:text-[#9AA0A6] border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] font-semibold shrink-0">
            {quotaLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeVersion?.changesSummary?.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAiChanges((s) => !s)}
              className="px-2.5 py-1.5 rounded-[6px] border border-[#0A66C2]/35 text-[#0A66C2] dark:text-[#378FE9] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">What AI improved</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-1.5 rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {showAiChanges && activeVersion?.changesSummary?.length > 0 && (
        <div className="px-4 py-2.5 bg-[#0A66C2]/[0.05] border-b border-[#0A66C2]/20 flex items-start justify-between gap-3 text-xs shrink-0">
          <div className="space-y-1">
            <div className="font-bold text-[#0A66C2] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>What AI improved vs your original draft</span>
            </div>
            <ul className="space-y-0.5 text-[#191919] dark:text-[#E9ECEF]">
              {activeVersion.changesSummary.map((c, idx) => (
                <li key={idx}>• {c}</li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => setShowAiChanges(false)}
            className="text-[#65676B] hover:text-[#191919] p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile View Switcher */}
      <div className="md:hidden flex border-b border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] shrink-0">
        <button
          type="button"
          onClick={() => setMobilePane('builder')}
          className={`flex-1 py-2 text-xs font-semibold border-b-2 ${
            mobilePane === 'builder'
              ? 'border-[#0A66C2] text-[#0A66C2]'
              : 'border-transparent text-[#65676B]'
          }`}
        >
          Builder & ATS
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('preview')}
          className={`flex-1 py-2 text-xs font-semibold border-b-2 ${
            mobilePane === 'preview'
              ? 'border-[#0A66C2] text-[#0A66C2]'
              : 'border-transparent text-[#65676B]'
          }`}
        >
          Resume Preview
        </button>
      </div>

      {/* Overleaf-style Split View */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Pane: Intake Form / ATS Score / Edit Output / Version History */}
        <section
          className={`w-full md:w-[46%] lg:w-[44%] flex flex-col border-r border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] min-h-0 ${
            mobilePane === 'builder' ? 'flex' : 'hidden md:flex'
          }`}
        >
          {/* Left Pane Navigation Tabs (Clean SaaS Underline Tabs) */}
          <div className="px-4 border-b border-[#E0DFDC] dark:border-[#2D3238] flex items-center gap-4 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => setLeftTab('intake')}
              className={`py-2.5 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 border-b-2 transition-colors ${
                leftTab === 'intake'
                  ? 'border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9]'
                  : 'border-transparent text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Editor</span>
            </button>

            <button
              type="button"
              onClick={() => setLeftTab('ats')}
              className={`py-2.5 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 border-b-2 transition-colors ${
                leftTab === 'ats'
                  ? 'border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9]'
                  : 'border-transparent text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>ATS Audit</span>
              {displayedAtsReport && (
                <span className="px-1.5 py-0.2 rounded bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[10px] font-bold">
                  {displayedAtsReport.score}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLeftTab('edit')}
              disabled={!activeVersion}
              className={`py-2.5 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 border-b-2 transition-colors disabled:opacity-40 ${
                leftTab === 'edit'
                  ? 'border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9]'
                  : 'border-transparent text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919]'
              }`}
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>Source Text</span>
            </button>

            <button
              type="button"
              onClick={() => setLeftTab('history')}
              className={`py-2.5 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 border-b-2 transition-colors ${
                leftTab === 'history'
                  ? 'border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9]'
                  : 'border-transparent text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Versions ({versions.length})</span>
            </button>
          </div>

          {/* Loading State Banner */}
          {isGenerating && (
            <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#16191D] border-b border-[#E0DFDC] dark:border-[#2D3238] space-y-2 shrink-0 animate-fade-slide">
              <div className="flex items-center gap-3">
                <Loader2 className="w-4 h-4 text-[#0A66C2] animate-spin shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                    <TextShimmer className="text-xs font-medium">
                      {LOADING_MESSAGES[loadingMsgIdx]}
                    </TextShimmer>
                    <span className="text-[#0A66C2]">{generateProgress}%</span>
                  </div>
                  <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                    Structuring bullets, auditing ATS keywords, and fitting A4 layout
                  </div>
                </div>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E0DFDC] dark:bg-[#2D3238] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0A66C2] via-[#378FE9] to-[#0A66C2] animate-shimmer-bar transition-all duration-500"
                  style={{ width: `${generateProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorBanner && (
            <div className="px-4 py-2.5 bg-[#B24020]/10 border-b border-[#B24020]/30 flex items-start justify-between gap-2 text-xs text-[#B24020] shrink-0">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner('')}
                aria-label="Dismiss error"
                className="shrink-0 hover:opacity-75"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Left Pane Body */}
          <div key={leftTab} className="flex-1 min-h-0 flex flex-col animate-page-enter">
            {leftTab === 'intake' && (
              <IntakeForm
                intake={intake}
                onChange={setIntake}
                stepIndex={stepIndex}
                onStepChange={setStepIndex}
                onGenerate={handleGenerate}
                onResetToBlank={handleResetToBlank}
                onImportPdf={handleImportPdf}
                isImporting={isImporting}
                importProgress={importProgress}
                importError={importError}
                importedFields={importedFields}
                isGenerating={isGenerating}
                cooldownSec={cooldownSec}
                freeResumesLeft={freeResumesLeft}
                isSubscribed={isSubscribed}
                onOpenUpgrade={() => openUpgradeModal('resume_limit')}
              />
            )}

            {leftTab === 'ats' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <AtsScoreCard
                  report={displayedAtsReport}
                  tokenLog={activeVersion?.tokenLog || null}
                  fixingIssueId={fixingIssueId}
                  fixCount={activeVersion?.fixCount || 0}
                  lastFixDelta={lastFixDelta}
                  canUndo={Boolean(undoSnapshot && undoSnapshot.versionId === activeVersion?.id)}
                  onUndoFix={handleUndoFix}
                  onFixIssue={handleFixIssue}
                  onAddCertificate={handleAddCertificate}
                  onAddProjectFromFix={handleAddProjectFromFix}
                />

                {displayedAtsReport && displayedAtsReport.score < 80 && (
                  <div className="p-4 rounded-[8px] border border-amber-500/30 bg-amber-500/[0.05] space-y-2.5">
                    <div className="text-xs font-bold text-[#191919] dark:text-[#E9ECEF]">
                      Boost your ATS score ({displayedAtsReport.score}/100)
                    </div>
                    <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                      A higher score can improve your chances with more job applications.
                    </p>
                    {(displayedAtsReport.issues || []).length > 0 && (
                      <ul className="space-y-1.5 text-[11px] text-[#191919] dark:text-[#E9ECEF]">
                        {displayedAtsReport.issues.slice(0, 4).map((iss) => (
                          <li key={iss.id} className="flex items-start gap-1.5">
                            <span className="font-semibold text-amber-700 dark:text-amber-300">•</span>
                            <span>
                              <strong>{iss.title}:</strong> {iss.fixActionLabel || iss.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {studentDashboard?.profile?.skillRoadmap?.missingSkills?.length > 0 && (
                  <div className="p-4 rounded-[8px] border border-[#0A66C2]/30 bg-[#0A66C2]/[0.04] space-y-2">
                    <div className="text-xs font-bold text-[#0A66C2] dark:text-[#378FE9]">
                      Unlock skill for {studentDashboard.profile.careerAim || studentDashboard.profile.skillRoadmap.role}
                    </div>
                    <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                      Missing skills detected for your target role:{' '}
                      <strong className="text-[#191919] dark:text-[#E9ECEF]">
                        {studentDashboard.profile.skillRoadmap.missingSkills.join(', ')}
                      </strong>
                    </p>
                    <a
                      href="https://www.skillflowlearning.in/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182]"
                    >
                      Unlock skill on SkillFlow Learning
                    </a>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating || cooldownSec > 0}
                  className="w-full py-2.5 px-4 rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {isGenerating
                    ? 'Optimizing...'
                    : cooldownSec > 0
                      ? `Wait ${cooldownSec}s`
                      : 'Re-generate with Updated Details'}
                </button>
              </div>
            )}

            {leftTab === 'edit' && activeVersion && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                <GeneratedSourceEditor
                  resume={activeVersion.resume}
                  onChange={handleUpdateGeneratedResume}
                  onRecalculateScore={handleRecalculateAts}
                />
              </div>
            )}

            {leftTab === 'history' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                <VersionHistory
                  versions={versions}
                  activeVersionId={activeVersionId}
                  onSelectVersion={handleSelectVersion}
                  onDeleteVersion={handleDeleteVersion}
                />
              </div>
            )}
          </div>
        </section>

        {/* Right Pane: Live A4 Resume Preview */}
        <section
          className={`flex-1 flex flex-col min-w-0 min-h-0 ${
            mobilePane === 'preview' ? 'flex' : 'hidden md:flex'
          }`}
        >
          <ResumePreview
            personal={displayedPersonal}
            resume={displayedResume}
            zoom={zoom}
            onZoomChange={setZoom}
            isDraft={!activeVersion}
          />
        </section>
      </div>

      <MissingContentModal
        open={missingPopup.open}
        atsScore={missingPopup.atsScore}
        missingProject={missingPopup.missingProject}
        missingCertificate={missingPopup.missingCertificate}
        onClose={() => setMissingPopup((p) => ({ ...p, open: false }))}
        onGoToDashboard={() => navigate('/')}
      />

      <ResumeAnalysisModal
        open={analysisModal.open}
        analysis={analysisModal.data}
        defaultCity={intake.personal?.city || ''}
        onClose={() => setAnalysisModal((p) => ({ ...p, open: false }))}
        onFixDetails={() => {
          setAnalysisModal((p) => ({ ...p, open: false }));
          setLeftTab('intake');
        }}
        onPreferencesSaved={async (_res, navigateToJobs) => {
          await refreshStudentData();
          setAnalysisModal((p) => ({ ...p, open: false }));
          if (navigateToJobs) {
            navigate('/jobs');
          }
        }}
      />
    </div>
  );
}
