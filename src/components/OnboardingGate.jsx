import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  Plus,
  Trash2,
  LayoutDashboard,
  LogOut,
} from 'lucide-react';
import { ParticleButton } from '@/components/ui/particle-button';
import {
  createEmptyIntakeData,
  buildDraftResumeFromIntake,
  validateIntakeStep,
  validateFullIntake,
  INTAKE_STEPS,
} from '../types/resumeSchema.js';
import {
  importResumePdf,
  generateResumeWithAI,
  scoreResumeLocally,
  MAX_UPLOAD_PDF_BYTES,
} from '../services/resumeApi.js';
import { useApp } from '../context/AppContext.jsx';
import AtsScoreCard from './resume/AtsScoreCard.jsx';
import ResumePreview from './resume/ResumePreview.jsx';
import MissingContentModal from './resume/MissingContentModal.jsx';
import CareerAimAndTestCard from './student/CareerAimAndTestCard.jsx';
import JobPreferencesCard from './student/JobPreferencesCard.jsx';
import ResumeAnalysisModal from './student/ResumeAnalysisModal.jsx';
import { apiFetch } from '../services/apiClient.js';

const STORAGE_KEYS = {
  INTAKE: 'jobready_resume_intake_v3',
  VERSIONS: 'jobready_resume_versions_v2',
  ACTIVE_VERSION: 'jobready_resume_active_version_v2',
};

function TagField({ label, items, onChange, placeholder }) {
  const [draft, setDraft] = useState('');

  const addItem = (raw = draft) => {
    const clean = String(raw || '').trim().replace(/,$/, '');
    if (!clean) return;
    if (!items.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      onChange([...items, clean]);
    }
    setDraft('');
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-[#09090b] dark:text-[#fafafa]">
        {label}
      </label>
      <div className="flex flex-wrap gap-1.5 p-2 rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b] min-h-[40px]">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f4f4f5] dark:bg-[#27272a] text-[11px] font-medium"
          >
            {item}
            <button
              type="button"
              onClick={() => onChange(items.filter((t) => t !== item))}
              aria-label={`Remove ${item}`}
              className="text-[#71717a] hover:text-[#09090b] dark:hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addItem();
            } else if (e.key === 'Backspace' && !draft && items.length > 0) {
              onChange(items.slice(0, -1));
            }
          }}
          onBlur={() => draft.trim() && addItem()}
          placeholder={placeholder}
          className="flex-1 min-w-[140px] bg-transparent text-xs outline-none text-[#09090b] dark:text-[#fafafa]"
        />
      </div>
    </div>
  );
}

function ListField({ label, items, onChange, placeholder }) {
  const [draft, setDraft] = useState('');

  const addItem = () => {
    const clean = draft.trim();
    if (!clean) return;
    if (!items.includes(clean)) {
      onChange([...items, clean]);
    }
    setDraft('');
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-[#09090b] dark:text-[#fafafa]">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
        />
        <button
          type="button"
          onClick={addItem}
          className="px-3 py-2 rounded-md border border-[#e4e4e7] dark:border-[#27272a] text-xs font-medium hover:bg-[#f4f4f5] dark:hover:bg-[#27272a] cursor-pointer"
        >
          Add
        </button>
      </div>
      {items.length > 0 && (
        <ul className="space-y-1">
          {items.map((item, idx) => (
            <li
              key={`${item}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#f4f4f5] dark:bg-[#27272a] text-xs"
            >
              <span className="truncate">{item}</span>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                aria-label="Remove item"
                className="text-[#71717a] hover:text-red-500 shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function OnboardingGate() {
  const {
    completeOnboarding,
    syncStudentFromIntake,
    setAtsScore,
    incrementResumesGenerated,
    isSubscribed,
    addToast,
    authUser,
    logoutDummy,
  } = useApp();

  const [stage, setStage] = useState('button'); // 'button' | 'name' | 'questions' | 'result'
  const [questionPage, setQuestionPage] = useState(0); // 0, 1, 2
  const [isAnimating, setIsAnimating] = useState(false);

  // Always start completely clean without pre-filled sample answers
  const [intake, setIntake] = useState(() => createEmptyIntakeData());
  const [error, setError] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importSuccess, setImportSuccess] = useState(false);
  const [instantAts, setInstantAts] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateProgress, setGenerateProgress] = useState(0);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isImporting) return;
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
    if (!isGenerating) return;
    setGenerateProgress(18);
    const t1 = setTimeout(() => setGenerateProgress((p) => (p < 46 ? 46 : p)), 600);
    const t2 = setTimeout(() => setGenerateProgress((p) => (p < 74 ? 74 : p)), 1800);
    const t3 = setTimeout(() => setGenerateProgress((p) => (p < 91 ? 91 : p)), 3500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [isGenerating]);

  const [generatedResult, setGeneratedResult] = useState(null); // { resume, atsReport }
  const [analysisModal, setAnalysisModal] = useState({ open: false, data: null });
  const [missingPopup, setMissingPopup] = useState({
    open: false,
    atsScore: 0,
    missingProject: false,
    missingCertificate: false,
  });

  const updatePersonal = (field, value) => {
    setError('');
    setIntake((prev) => ({
      ...prev,
      personal: { ...prev.personal, [field]: value },
    }));
  };

  const updateTarget = (field, value) => {
    setError('');
    setIntake((prev) => ({
      ...prev,
      target: { ...prev.target, [field]: value },
    }));
  };

  const updateEducation = (idx, field, value) => {
    setError('');
    setIntake((prev) => ({
      ...prev,
      education: prev.education.map((ed, i) => (i === idx ? { ...ed, [field]: value } : ed)),
    }));
  };

  const addEducation = () => {
    setIntake((prev) => ({
      ...prev,
      education: [
        ...prev.education,
        { id: `edu-${Date.now()}`, degree: '', college: '', year: '', cgpa: '' },
      ],
    }));
  };

  const removeEducation = (idx) => {
    if (intake.education.length <= 1) return;
    setIntake((prev) => ({
      ...prev,
      education: prev.education.filter((_, i) => i !== idx),
    }));
  };

  const updateProject = (idx, field, value) => {
    setError('');
    setIntake((prev) => ({
      ...prev,
      projects: prev.projects.map((p, i) => (i === idx ? { ...p, [field]: value } : p)),
    }));
  };

  const addProject = () => {
    setIntake((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        { id: `proj-${Date.now()}`, title: '', techStack: '', description: '', link: '' },
      ],
    }));
  };

  const removeProject = (idx) => {
    if (intake.projects.length <= 1) return;
    setIntake((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== idx),
    }));
  };

  const updateExperience = (idx, field, value) => {
    setError('');
    setIntake((prev) => ({
      ...prev,
      experience: prev.experience.map((ex, i) => (i === idx ? { ...ex, [field]: value } : ex)),
    }));
  };

  const addExperience = () => {
    setIntake((prev) => ({
      ...prev,
      experience: [
        ...prev.experience,
        { id: `exp-${Date.now()}`, company: '', role: '', duration: '', description: '' },
      ],
    }));
  };

  const removeExperience = (idx) => {
    setIntake((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== idx),
    }));
  };

  const runResumeAnalysis = async (targetIntake, targetResume = null) => {
    try {
      const res = await apiFetch('/api/student/analyze-resume', {
        method: 'POST',
        body: JSON.stringify({
          intake: targetIntake,
          resume: targetResume || undefined,
        }),
      });
      if (res?.atsReport) {
        setInstantAts(res.atsReport);
        setAtsScore(res.atsReport.score);
      }
      setAnalysisModal({ open: true, data: res });
      refreshStudentData();
      return res;
    } catch {
      return null;
    }
  };

  const handleFilePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setImportSuccess(false);

    const isPdf =
      file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Not a PDF. Please upload a valid .pdf file.');
      return;
    }
    if (file.size > MAX_UPLOAD_PDF_BYTES) {
      setError('File too large. Maximum PDF size is 2 MB.');
      return;
    }

    setIsImporting(true);
    try {
      const result = await importResumePdf(file);
      setImportProgress(95);
      const mergedIntake = {
        ...result.intake,
        personal: {
          ...result.intake.personal,
          name: result.intake.personal?.name?.trim() || intake.personal.name,
        },
        target: {
          ...result.intake.target,
          role: result.intake.target?.role?.trim() || intake.target.role,
        },
      };
      setIntake(mergedIntake);
      syncStudentFromIntake(mergedIntake);

      // Compute instant ATS score right after PDF extraction (0 extra LLM tokens)
      let quickAts = null;
      try {
        const draft = buildDraftResumeFromIntake(mergedIntake);
        quickAts = await scoreResumeLocally(draft, mergedIntake);
        if (quickAts) {
          setInstantAts(quickAts);
          setAtsScore(quickAts.score);
        }
      } catch {
        // non-blocking
      }

      try {
        localStorage.setItem(STORAGE_KEYS.INTAKE, JSON.stringify(mergedIntake));
        await apiFetch('/api/student/profile', {
          method: 'POST',
          body: JSON.stringify({
            intake: mergedIntake,
            atsReport: quickAts || undefined,
          }),
        });
      } catch {
        // non-blocking sync
      }
      setImportProgress(96);
      await runResumeAnalysis(mergedIntake);
      setImportProgress(100);
      setImportSuccess(true);
      addToast(
        quickAts
          ? `Resume extracted! Instant ATS Score: ${quickAts.score}/100`
          : 'Resume extracted & synced! Set Target Role to generate your ATS resume.',
        { type: 'success' }
      );
    } catch (err) {
      setError(err?.message || 'Could not read this PDF. Please enter your details manually.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleSubmitName = () => {
    if (!intake.personal.name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    setError('');
    setQuestionPage(0);
    setStage('questions');
  };

  const handleNextQuestions = () => {
    if (questionPage === 0) {
      const personalErr = validateIntakeStep('personal', intake);
      if (personalErr) {
        setError(personalErr);
        return;
      }
      const targetErr = validateIntakeStep('target', intake);
      if (targetErr) {
        setError(targetErr);
        return;
      }
      setError('');
      setQuestionPage(1);
      return;
    }

    if (questionPage === 1) {
      const eduErr = validateIntakeStep('education', intake);
      if (eduErr) {
        setError(eduErr);
        return;
      }
      const skillErr = validateIntakeStep('skills', intake);
      if (skillErr) {
        setError(skillErr);
        return;
      }
      const projErr = validateIntakeStep('projects', intake);
      if (projErr) {
        setError(projErr);
        return;
      }
      setError('');
      setQuestionPage(2);
    }
  };

  const handleGenerateResume = async () => {
    setError('');
    const fullErr = validateFullIntake(intake);
    if (fullErr) {
      setError(fullErr.message);
      const idx = INTAKE_STEPS.findIndex((s) => s.id === fullErr.stepId);
      if (idx <= 1) setQuestionPage(0);
      else if (idx <= 4) setQuestionPage(1);
      return;
    }

    setIsGenerating(true);
    try {
      const userId = intake.personal.email?.trim() || 'student-local';
      let resume;
      let atsReport;
      let model = '';
      let generateTokens = 0;

      try {
        const aiResult = await generateResumeWithAI(intake, userId);
        resume = aiResult.resume;
        atsReport = aiResult.atsReport;
        model = aiResult.meta?.model || '';
        generateTokens = aiResult.meta?.tokenLog?.generateTokens || 0;
      } catch {
        // Fallback to deterministic draft + backend ATS scorer if AI API is unavailable
        resume = buildDraftResumeFromIntake(intake);
        atsReport = await scoreResumeLocally(resume, intake);
        if (!atsReport) {
          atsReport = {
            score: 62,
            wordCount: 0,
            breakdown: {},
            matchedKeywords: intake.skills?.technical || [],
            missingKeywords: [],
            tips: ['Add measurable impact metrics to your project descriptions.'],
            issues: [],
          };
        }
      }

      const newVersion = {
        id: `ver-${Date.now()}`,
        createdAt: new Date().toISOString(),
        targetRole: intake.target.role,
        personal: { ...intake.personal },
        intakeSnapshot: JSON.parse(JSON.stringify(intake)),
        resume,
        atsReport,
        model,
        fixCount: 0,
        tokenLog: {
          importTokens: 0,
          generateTokens,
          fixTokens: 0,
        },
      };

      try {
        localStorage.setItem(STORAGE_KEYS.INTAKE, JSON.stringify(intake));
        const existingRaw = localStorage.getItem(STORAGE_KEYS.VERSIONS);
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        const updatedVersions = [newVersion, ...(Array.isArray(existing) ? existing : [])].slice(0, 20);
        localStorage.setItem(STORAGE_KEYS.VERSIONS, JSON.stringify(updatedVersions));
        localStorage.setItem(STORAGE_KEYS.ACTIVE_VERSION, newVersion.id);
      } catch {
        // ignore storage errors
      }

      syncStudentFromIntake(intake);
      if (atsReport?.score) {
        setAtsScore(atsReport.score);
      }
      // Persist to SQLite student_profiles even if fallback deterministic resume was used
      try {
        await apiFetch('/api/student/profile', {
          method: 'POST',
          body: JSON.stringify({ intake, resume, atsReport }),
        });
      } catch {
        // non-blocking
      }
      if (!isSubscribed) {
        incrementResumesGenerated();
      }

      setGenerateProgress(100);
      setGeneratedResult({ resume, atsReport });
      setStage('result');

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
    } catch (err) {
      setError(err?.message || 'Failed to generate resume. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Pure full-page entry button
  if (stage === 'button') {
    return (
      <div className="relative min-h-screen w-full bg-white dark:bg-[#09090b] flex items-center justify-center p-4">
        <div className="fixed top-4 right-4 flex items-center gap-2">
          {authUser?.email && (
            <span className="hidden sm:inline-block text-xs text-[#71717a] dark:text-[#a1a1aa] px-2.5 py-1 rounded-full bg-[#f4f4f5] dark:bg-[#18181b] border border-[#e4e4e7] dark:border-[#27272a]">
              {authUser.email}
            </span>
          )}
          <button
            type="button"
            onClick={logoutDummy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#18181b] text-xs font-medium text-[#52525b] dark:text-[#d4d4d8] hover:bg-[#f4f4f5] dark:hover:bg-[#27272a] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
        <ParticleButton
          type="button"
          variant="default"
          successDuration={700}
          onClick={() => {
            if (!isAnimating) setIsAnimating(true);
          }}
          onSuccess={() => {
            setIsAnimating(false);
            setStage('name');
          }}
          className={`cursor-pointer ${isAnimating ? 'pointer-events-none' : ''}`}
        >
          Ready to become Job Ready
        </ParticleButton>
      </div>
    );
  }

  // Stage: Generated Resume + ATS Score Result
  if (stage === 'result' && generatedResult) {
    return (
      <div className="min-h-screen w-full bg-[#F3F5F8] dark:bg-[#0F1216] flex flex-col">
        <header className="h-14 bg-white dark:bg-[#1B1F23] border-b border-[#E0DFDC] dark:border-[#2D3238] px-4 lg:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF]">
              Your ATS Resume &amp; Score
            </span>
            <span className="px-2.5 py-0.5 rounded bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-xs font-semibold">
              ATS Score: {generatedResult.atsReport?.score ?? 0}/100
            </span>
          </div>

          <ParticleButton
            type="button"
            variant="default"
            successDuration={550}
            showIcon={false}
            onSuccess={completeOnboarding}
            className="h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Go to Dashboard</span>
          </ParticleButton>
        </header>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
          <div className="lg:col-span-5 border-r border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] p-4 sm:p-5 overflow-y-auto space-y-4">
            <AtsScoreCard report={generatedResult.atsReport} />
            <JobPreferencesCard
              compact
              defaultRole={intake.target?.role || ''}
              defaultCity={intake.personal?.city || ''}
              onSearchNow={() => completeOnboarding()}
            />
            <CareerAimAndTestCard
              atsScore={generatedResult.atsReport?.score}
              onGoToJobs={completeOnboarding}
              onGoToResume={completeOnboarding}
            />
          </div>
          <div className="lg:col-span-7 overflow-y-auto">
            <ResumePreview
              personal={intake.personal}
              resume={generatedResult.resume}
              zoom={90}
              isDraft={false}
            />
          </div>
        </div>

        <MissingContentModal
          open={missingPopup.open}
          atsScore={missingPopup.atsScore}
          missingProject={missingPopup.missingProject}
          missingCertificate={missingPopup.missingCertificate}
          onClose={() => setMissingPopup((p) => ({ ...p, open: false }))}
          onGoToDashboard={completeOnboarding}
        />
      </div>
    );
  }

  // Stage: Name & Resume Questions Popup
  return (
    <div className="min-h-screen w-full bg-white dark:bg-[#09090b] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="JobReady Resume Setup"
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      >
        <div className="bg-white dark:bg-[#18181b] border border-[#e4e4e7] dark:border-[#27272a] rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto animate-modal-in">
          {/* POPUP 1: ASK NAME */}
          {stage === 'name' && (
            <div className="p-6 space-y-5">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-[#09090b] dark:text-[#fafafa]">
                  Enter your name
                </h2>
                <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
                  We will ask your resume details next and generate your ATS score before opening the dashboard.
                </p>
              </div>

              {error && (
                <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#09090b] dark:text-[#fafafa] mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  autoFocus
                  value={intake.personal.name}
                  onChange={(e) => updatePersonal('name', e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && intake.personal.name.trim()) {
                      e.preventDefault();
                      handleSubmitName();
                    }
                  }}
                  placeholder="Enter your full name"
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa] focus:outline-none focus:ring-2 focus:ring-[#18181b] dark:focus:ring-[#fafafa]"
                />
              </div>

              {intake.personal.name.trim().length > 0 && (
                <div className="flex justify-end pt-1 animate-fade-slide">
                  <ParticleButton
                    type="button"
                    variant="default"
                    successDuration={600}
                    onSuccess={handleSubmitName}
                    className="cursor-pointer"
                  >
                    Submit
                  </ParticleButton>
                </div>
              )}
            </div>
          )}

          {/* POPUP 2: ALL RESUME QUESTIONS (3-4 AT A TIME + UPLOAD RESUME OPTION) */}
          {stage === 'questions' && (
            <div className="p-6 space-y-4 max-h-[88vh] overflow-y-auto animate-fade-slide">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa]">
                    Question Group {questionPage + 1} of 3
                  </div>
                  <h2 className="text-base font-semibold text-[#09090b] dark:text-[#fafafa]">
                    {questionPage === 0
                      ? `Hi ${intake.personal.name.trim()}, contact and target role`
                      : questionPage === 1
                        ? 'Education, skills, and projects'
                        : 'Experience and certifications'}
                  </h2>
                </div>
              </div>

              {error && (
                <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* PAGE 0: UPLOAD RESUME + CONTACT & TARGET ROLE */}
              {questionPage === 0 && (
                <div className="space-y-4">
                  <div className="p-3 rounded-lg border border-[#e4e4e7] dark:border-[#27272a] bg-[#f4f4f5]/60 dark:bg-[#27272a]/40 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">
                        Upload a resume for fast setup
                      </div>
                      <div className="text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                        Optional PDF (max 2 MB) to auto-fill all questions
                      </div>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={handleFilePicked}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isImporting}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#18181b] text-xs font-medium text-[#09090b] dark:text-[#fafafa] inline-flex items-center gap-1.5 hover:bg-[#f4f4f5] dark:hover:bg-[#27272a] disabled:opacity-60 cursor-pointer"
                    >
                      {isImporting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Extracting...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Resume (PDF)</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isImporting && (
                    <div className="p-3 rounded-lg border border-[#0A66C2]/30 bg-[#0A66C2]/[0.05] space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#0A66C2]">
                        <span className="inline-flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            {importProgress < 35
                              ? 'Reading PDF file...'
                              : importProgress < 70
                                ? 'Extracting text, LinkedIn & GitHub hyperlinks...'
                                : importProgress < 92
                                  ? 'Structuring resume fields with AI...'
                                  : 'Syncing extracted profile...'}
                          </span>
                        </span>
                        <span>{importProgress}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#e4e4e7] dark:bg-[#27272a] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0A66C2] transition-all duration-300"
                          style={{ width: `${importProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {importSuccess && !isImporting && (
                    <div className="space-y-2.5">
                      <div className="p-2.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-400 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            Resume extracted &amp; synced ({intake.skills.technical.length} skills,{' '}
                            {intake.projects.filter((p) => p.title).length} projects).
                          </span>
                        </div>
                        {!validateFullIntake(intake) && (
                          <button
                            type="button"
                            onClick={handleGenerateResume}
                            disabled={isGenerating}
                            className="px-2.5 py-1 rounded bg-[#057642] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Generate Full ATS Resume
                          </button>
                        )}
                      </div>

                      {instantAts && (
                        <div className="p-3 rounded-lg border border-[#0A66C2]/25 bg-[#0A66C2]/[0.04] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#191919] dark:text-[#E9ECEF]">
                              Instant Resume ATS Score
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                instantAts.score >= 80
                                  ? 'bg-[#057642]/15 text-[#057642]'
                                  : instantAts.score >= 65
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-[#B24020]/15 text-[#B24020]'
                              }`}
                            >
                              {instantAts.score}/100
                            </span>
                          </div>
                          <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                            {instantAts.score >= 80
                              ? 'Strong baseline — your resume already clears the 80+ ATS threshold.'
                              : instantAts.score >= 65
                                ? 'Fair baseline — add your Target Role & missing project details/metrics to cross 80.'
                                : 'Needs improvement — complete Target Role, skills, and measurable project bullets below.'}
                          </p>
                          {(instantAts.issues || []).length > 0 && (
                            <ul className="text-[11px] text-[#191919] dark:text-[#E9ECEF] space-y-0.5">
                              {instantAts.issues.slice(0, 3).map((iss) => (
                                <li key={iss.id}>• {iss.title}</li>
                              ))}
                            </ul>
                          )}
                          {analysisModal.data && (
                            <button
                              type="button"
                              onClick={() =>
                                setAnalysisModal((prev) => ({ ...prev, open: true }))
                              }
                              className="px-2.5 py-1 rounded bg-[#0A66C2] text-white text-[11px] font-semibold hover:bg-[#004182] cursor-pointer"
                            >
                              Open AI Suggestions &amp; Dream Roles
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Email *</label>
                      <input
                        type="email"
                        value={intake.personal.email}
                        onChange={(e) => updatePersonal('email', e.target.value)}
                        placeholder="Enter your email address"
                        className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Phone *</label>
                      <input
                        type="text"
                        value={intake.personal.phone}
                        onChange={(e) => updatePersonal('phone', e.target.value)}
                        placeholder="Enter your phone number"
                        className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">City *</label>
                      <input
                        type="text"
                        value={intake.personal.city}
                        onChange={(e) => updatePersonal('city', e.target.value)}
                        placeholder="Enter your city"
                        className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Target Role *</label>
                      <input
                        type="text"
                        value={intake.target.role}
                        onChange={(e) => updateTarget('role', e.target.value)}
                        placeholder="Enter your target job role"
                        className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                      />
                      {!intake.target.role.trim() && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {[
                            'Full Stack Developer',
                            'Software Development Engineer',
                            'Frontend Developer',
                            'Backend Developer',
                            'Data Analyst',
                          ].map((roleOpt) => (
                            <button
                              key={roleOpt}
                              type="button"
                              onClick={() => updateTarget('role', roleOpt)}
                              className="px-2 py-0.5 rounded-full border border-[#e4e4e7] dark:border-[#27272a] hover:border-[#0A66C2] text-[10px] font-medium text-[#71717a] hover:text-[#0A66C2] cursor-pointer"
                            >
                              + {roleOpt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium mb-1">LinkedIn URL</label>
                      <input
                        type="url"
                        value={intake.personal.linkedin}
                        onChange={(e) => updatePersonal('linkedin', e.target.value)}
                        placeholder="LinkedIn profile URL"
                        className="w-full px-2.5 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">GitHub URL</label>
                      <input
                        type="url"
                        value={intake.personal.github}
                        onChange={(e) => updatePersonal('github', e.target.value)}
                        placeholder="GitHub profile URL"
                        className="w-full px-2.5 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Portfolio URL</label>
                      <input
                        type="url"
                        value={intake.personal.portfolio}
                        onChange={(e) => updatePersonal('portfolio', e.target.value)}
                        placeholder="Portfolio website URL"
                        className="w-full px-2.5 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Job Description (optional)
                    </label>
                    <textarea
                      rows={3}
                      value={intake.target.jobDescription}
                      onChange={(e) => updateTarget('jobDescription', e.target.value)}
                      placeholder="Paste target job description for ATS tailoring"
                      className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                    />
                  </div>
                </div>
              )}

              {/* PAGE 1: EDUCATION, SKILLS & PROJECTS */}
              {questionPage === 1 && (
                <div className="space-y-4">
                  {/* Education */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold">Education *</label>
                      <button
                        type="button"
                        onClick={addEducation}
                        className="px-2.5 py-1 rounded-md border border-[#e4e4e7] dark:border-[#27272a] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add education
                      </button>
                    </div>
                    {intake.education.map((ed, idx) => (
                      <div
                        key={ed.id || idx}
                        className="p-3 rounded-lg border border-[#e4e4e7] dark:border-[#27272a] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-[#71717a]">
                            Education {idx + 1}
                          </span>
                          {intake.education.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeEducation(idx)}
                              aria-label="Remove education"
                              className="text-[#71717a] hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={ed.degree}
                            onChange={(e) => updateEducation(idx, 'degree', e.target.value)}
                            placeholder="Degree *"
                            className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                          />
                          <input
                            type="text"
                            value={ed.college}
                            onChange={(e) => updateEducation(idx, 'college', e.target.value)}
                            placeholder="College / University *"
                            className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                          />
                          <input
                            type="text"
                            value={ed.year}
                            onChange={(e) => updateEducation(idx, 'year', e.target.value)}
                            placeholder="Year *"
                            className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                          />
                          <input
                            type="text"
                            value={ed.cgpa}
                            onChange={(e) => updateEducation(idx, 'cgpa', e.target.value)}
                            placeholder="CGPA / Percentage (optional)"
                            className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Skills */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TagField
                      label="Technical Skills * (Enter or comma)"
                      items={intake.skills.technical}
                      onChange={(technical) => {
                        setError('');
                        setIntake((prev) => ({ ...prev, skills: { ...prev.skills, technical } }));
                      }}
                      placeholder="Type a technical skill"
                    />
                    <TagField
                      label="Soft Skills (optional)"
                      items={intake.skills.soft}
                      onChange={(soft) => {
                        setError('');
                        setIntake((prev) => ({ ...prev, skills: { ...prev.skills, soft } }));
                      }}
                      placeholder="Type a soft skill"
                    />
                  </div>

                  {/* Projects */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold">Projects *</label>
                      <button
                        type="button"
                        onClick={addProject}
                        className="px-2.5 py-1 rounded-md border border-[#e4e4e7] dark:border-[#27272a] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add project
                      </button>
                    </div>
                    {intake.projects.map((proj, idx) => (
                      <div
                        key={proj.id || idx}
                        className="p-3 rounded-lg border border-[#e4e4e7] dark:border-[#27272a] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-[#71717a]">
                            Project {idx + 1}
                          </span>
                          {intake.projects.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeProject(idx)}
                              aria-label="Remove project"
                              className="text-[#71717a] hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={proj.title}
                          onChange={(e) => updateProject(idx, 'title', e.target.value)}
                          placeholder="Project title *"
                          className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={proj.techStack}
                            onChange={(e) => updateProject(idx, 'techStack', e.target.value)}
                            placeholder="Tech stack *"
                            className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                          />
                          <input
                            type="url"
                            value={proj.link}
                            onChange={(e) => updateProject(idx, 'link', e.target.value)}
                            placeholder="Project link (optional)"
                            className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={proj.description}
                          onChange={(e) => updateProject(idx, 'description', e.target.value)}
                          placeholder="Describe what you built and the measurable outcome *"
                          className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PAGE 2: EXPERIENCE & EXTRAS */}
              {questionPage === 2 && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold">
                        Internships / Work Experience (optional)
                      </label>
                      <button
                        type="button"
                        onClick={addExperience}
                        className="px-2.5 py-1 rounded-md border border-[#e4e4e7] dark:border-[#27272a] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add experience
                      </button>
                    </div>

                    {intake.experience.length === 0 ? (
                      <div className="p-3 rounded-lg border border-dashed border-[#e4e4e7] dark:border-[#27272a] text-xs text-[#71717a]">
                        No experience added yet. Click &quot;Add experience&quot; if you have internships or part-time roles.
                      </div>
                    ) : (
                      intake.experience.map((ex, idx) => (
                        <div
                          key={ex.id || idx}
                          className="p-3 rounded-lg border border-[#e4e4e7] dark:border-[#27272a] space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium text-[#71717a]">
                              Experience {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeExperience(idx)}
                              aria-label="Remove experience"
                              className="text-[#71717a] hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={ex.company}
                              onChange={(e) => updateExperience(idx, 'company', e.target.value)}
                              placeholder="Company / Organization"
                              className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                            />
                            <input
                              type="text"
                              value={ex.role}
                              onChange={(e) => updateExperience(idx, 'role', e.target.value)}
                              placeholder="Role / Title"
                              className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                            />
                          </div>
                          <input
                            type="text"
                            value={ex.duration}
                            onChange={(e) => updateExperience(idx, 'duration', e.target.value)}
                            placeholder="Duration"
                            className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                          />
                          <textarea
                            rows={2}
                            value={ex.description}
                            onChange={(e) => updateExperience(idx, 'description', e.target.value)}
                            placeholder="Describe what you built or delivered"
                            className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                          />
                        </div>
                      ))
                    )}
                  </div>

                  <ListField
                    label="Certifications (optional)"
                    items={intake.extras.certifications}
                    onChange={(certifications) =>
                      setIntake((prev) => ({ ...prev, extras: { ...prev.extras, certifications } }))
                    }
                    placeholder="Enter a certification name"
                  />

                  <ListField
                    label="Achievements (optional)"
                    items={intake.extras.achievements}
                    onChange={(achievements) =>
                      setIntake((prev) => ({ ...prev, extras: { ...prev.extras, achievements } }))
                    }
                    placeholder="Enter an achievement"
                  />

                  <ListField
                    label="Extracurricular Activities (optional)"
                    items={intake.extras.extracurricular}
                    onChange={(extracurricular) =>
                      setIntake((prev) => ({ ...prev, extras: { ...prev.extras, extracurricular } }))
                    }
                    placeholder="Enter an extracurricular activity"
                  />
                </div>
              )}

              {/* FOOTER */}
              {isGenerating && (
                <div className="p-3 rounded-lg border border-[#0A66C2]/30 bg-[#0A66C2]/[0.05] space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0A66C2]">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        {generateProgress < 40
                          ? 'Analyzing your skills & projects...'
                          : generateProgress < 72
                            ? 'Tailoring ATS-ready resume...'
                            : generateProgress < 92
                              ? 'Calculating ATS score & optimizing...'
                              : 'Saving resume to your profile...'}
                      </span>
                    </span>
                    <span>{generateProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#e4e4e7] dark:bg-[#27272a] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0A66C2] transition-all duration-300"
                      style={{ width: `${generateProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="pt-3 flex items-center justify-between gap-2 border-t border-[#e4e4e7] dark:border-[#27272a]">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    if (questionPage === 0) setStage('name');
                    else setQuestionPage((p) => p - 1);
                  }}
                  className="px-3 py-2 rounded-md border border-[#e4e4e7] dark:border-[#27272a] text-xs font-medium cursor-pointer"
                >
                  Back
                </button>

                {questionPage < 2 ? (
                  <ParticleButton
                    type="button"
                    variant="default"
                    successDuration={500}
                    onSuccess={handleNextQuestions}
                    className="cursor-pointer"
                  >
                    Submit &amp; Next
                  </ParticleButton>
                ) : (
                  <ParticleButton
                    type="button"
                    variant="default"
                    successDuration={500}
                    disabled={isGenerating}
                    onSuccess={handleGenerateResume}
                    className="cursor-pointer"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Generating Resume &amp; ATS Score...</span>
                      </>
                    ) : (
                      <span>Generate Resume &amp; ATS Score</span>
                    )}
                  </ParticleButton>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <ResumeAnalysisModal
        open={analysisModal.open}
        analysis={analysisModal.data}
        defaultCity={intake.personal?.city || ''}
        onClose={() => setAnalysisModal((prev) => ({ ...prev, open: false }))}
        onFixDetails={() => {
          setAnalysisModal((prev) => ({ ...prev, open: false }));
          setStage('questions');
          setQuestionPage(0);
        }}
        onPreferencesSaved={async (_res, navigateToJobs) => {
          await refreshStudentData();
          setAnalysisModal((prev) => ({ ...prev, open: false }));
          if (navigateToJobs) {
            completeOnboarding();
          }
        }}
      />
    </div>
  );
}
