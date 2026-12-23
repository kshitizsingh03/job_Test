import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  FileEdit,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  Sparkles,
  LogOut,
  ArrowRight,
  Target,
  Rocket,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { createEmptyIntakeData } from '../types/resumeSchema.js';
import { importResumePdf, MAX_UPLOAD_PDF_BYTES } from '../services/resumeApi.js';
import { apiFetch } from '../services/apiClient.js';
import RocketLaunchButton from './ui/RocketLaunchButton.jsx';
import { TextShimmer } from './ui/text-shimmer.tsx';

const ANALYSIS_MESSAGES = [
  'Reading your profile...',
  'Comparing with your dream role...',
  'Finding real skill & project gaps...',
  'Building your 4-week action plan...',
];

function TagInput({ label, items, onChange, placeholder }) {
  const [draft, setDraft] = useState('');

  const addTag = (raw = draft) => {
    const clean = String(raw || '').trim().replace(/,$/, '');
    if (!clean) return;
    if (!items.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onChange([...items, clean]);
    }
    setDraft('');
  };

  return (
    <div>
      <label className="block text-xs font-semibold mb-1.5">{label}</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addTag();
            }
          }}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
        />
        <button
          type="button"
          onClick={() => addTag()}
          className="px-3 py-2 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold hover:border-[#0A66C2] cursor-pointer"
        >
          Add
        </button>
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {items.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[11px] font-medium"
            >
              {item}
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(items.filter((x) => x !== item))}
                className="hover:text-[#B24020] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OnboardingGate({ onManual, onBack } = {}) {
  const { authUser, logoutDummy, refreshStudentData, completeOnboarding, addToast } = useApp();

  // Steps: 'choose' -> 'form' (if fill details) -> 'aim' (popup) -> 'analyzing' -> dashboard
  const [step, setStep] = useState(onManual?'form':'choose'); // 'choose' | 'form' | 'aim' | 'analyzing'
  const [sourceMode, setSourceMode] = useState('form'); // 'resume' | 'form'

  const [name, setName] = useState(() => authUser?.name?.trim() || '');
  const [intake, setIntake] = useState(() => ({
    ...createEmptyIntakeData(),
    personal: {
      ...createEmptyIntakeData().personal,
      name: authUser?.name?.trim() || '',
      email: authUser?.email?.trim() || '',
    },
    projects: [],
    experience: [],
  }));

  const [error, setError] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const fileInputRef = useRef(null);

  const [suggestedRoles, setSuggestedRoles] = useState([]);
  const [aimLoading, setAimLoading] = useState(false);
  const [aimRole, setAimRole] = useState('');

  const [analysisMsgIdx, setAnalysisMsgIdx] = useState(0);

  useEffect(() => {
    if (authUser?.name && !name) {
      setName(authUser.name);
      setIntake((prev) => ({
        ...prev,
        personal: {
          ...prev.personal,
          name: prev.personal.name || authUser.name,
          email: prev.personal.email || authUser.email || '',
        },
      }));
    }
  }, [authUser]);

  useEffect(() => {
    if (!isImporting) {
      setImportProgress(0);
      return;
    }
    setImportProgress(18);
    const t1 = setTimeout(() => setImportProgress((p) => (p < 48 ? 48 : p)), 450);
    const t2 = setTimeout(() => setImportProgress((p) => (p < 78 ? 78 : p)), 1200);
    const t3 = setTimeout(() => setImportProgress((p) => (p < 92 ? 92 : p)), 2400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [isImporting]);

  useEffect(() => {
    if (step !== 'analyzing') return;
    setAnalysisMsgIdx(0);
    const timer = setInterval(() => {
      setAnalysisMsgIdx((prev) => (prev + 1) % ANALYSIS_MESSAGES.length);
    }, 1600);
    return () => clearInterval(timer);
  }, [step]);

  const loadRoleSuggestions = async (nextIntake) => {
    setAimLoading(true);
    try {
      const res = await apiFetch('/api/student/aim-suggestions', {
        method: 'POST',
        body: JSON.stringify({ intake: nextIntake }),
      });
      const roles = res.suggestedRoles || [];
      setSuggestedRoles(roles);
      if (roles[0] && !aimRole) {
        setAimRole(roles[0]);
      }
    } catch {
      setSuggestedRoles(['Full Stack Developer', 'Backend Engineer', 'Data Analyst']);
    } finally {
      setAimLoading(false);
    }
  };

  const handleUploadResumePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');

    const isPdf =
      file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Not a PDF. Please choose a valid .pdf resume file.');
      return;
    }
    if (file.size > MAX_UPLOAD_PDF_BYTES) {
      setError('File too large. Maximum PDF size is 2 MB.');
      return;
    }

    setIsImporting(true);
    try {
      const result = await importResumePdf(file);
      setImportProgress(96);
      const cleanName =
        name.trim() || result.intake?.personal?.name?.trim() || authUser?.name || '';
      const mergedIntake = {
        ...result.intake,
        personal: {
          ...result.intake.personal,
          name: cleanName,
          email: result.intake.personal?.email?.trim() || authUser?.email || '',
        },
      };
      setIntake(mergedIntake);
      if (cleanName) setName(cleanName);
      setSourceMode('resume');

      await apiFetch('/api/student/profile', {
        method: 'POST',
        body: JSON.stringify({ intake: mergedIntake }),
      });

      setImportProgress(100);
      addToast('Resume imported! Pick your dream job role next.', { type: 'success' });
      setStep('aim');
      await loadRoleSuggestions(mergedIntake);
    } catch (err) {
      setError(err?.message || 'Could not read this PDF. You can fill your details instead.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleOpenShortForm = () => {
    setError('');
    if (!name.trim()) {
      setError('Please enter your name first.');
      return;
    }
    setIntake((prev) => ({
      ...prev,
      personal: {
        ...prev.personal,
        name: name.trim(),
        email: prev.personal.email || authUser?.email || '',
      },
    }));
    setSourceMode('form');
    setStep('form');
  };

  const handleSubmitShortForm = async (e) => {
    e.preventDefault();
    setError('');
    const edu = intake.education[0] || {};
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!edu.college?.trim() || !edu.degree?.trim()) {
      setError('Please enter your college and degree/branch.');
      return;
    }
    if ((intake.skills.technical || []).length === 0) {
      setError('Please add at least one skill.');
      return;
    }

    const updatedIntake = {
      ...intake,
      personal: {
        ...intake.personal,
        name: name.trim(),
        email: intake.personal.email || authUser?.email || '',
      },
    };
    if (onManual) return onManual(updatedIntake);
    setIntake(updatedIntake);

    try {
      await apiFetch('/api/student/profile', {
        method: 'POST',
        body: JSON.stringify({ intake: updatedIntake }),
      });
    } catch {
      // non-blocking before onboarding complete
    }

    setStep('aim');
    await loadRoleSuggestions(updatedIntake);
  };

  const handleCompleteWithAim = async (e) => {
    e?.preventDefault();
    const chosen = aimRole.trim();
    if (!chosen) {
      setError('Please pick a role chip or type your aim job.');
      return;
    }
    setError('');
    setStep('analyzing');

    try {
      await apiFetch('/api/student/onboarding/complete', {
        method: 'POST',
        body: JSON.stringify({
          aimRole: chosen,
          intake,
          sourceMode,
        }),
      });
      await refreshStudentData();
      completeOnboarding();
    } catch (err) {
      setError(err?.message || 'Could not generate your gap report. Please try again.');
      setStep('aim');
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F3F5F8] dark:bg-[#0F1216] text-[#191919] dark:text-[#E9ECEF] flex flex-col">
      {/* Top Bar */}
      <header className="h-14 px-4 lg:px-8 flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[8px] bg-[#0A66C2] text-white font-bold text-sm flex items-center justify-center">
            JR
          </div>
          <span className="font-bold text-sm">JobReady Onboarding</span>
        </div>

        <div className="flex items-center gap-2">
          {authUser?.email && (
            <span className="hidden sm:inline-block text-xs text-[#65676B] dark:text-[#9AA0A6] px-2.5 py-1 rounded-full bg-[#F3F5F8] dark:bg-[#252A30]">
              {authUser.email}
            </span>
          )}
          <button
            type="button"
            onClick={logoutDummy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium hover:border-[#0A66C2] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-4">
        {/* STEP 1: NAME + UPLOAD OR FILL DETAILS */}
        {step === 'choose' && (
          <div className="w-full max-w-xl bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[14px] p-6 sm:p-8 shadow-sm space-y-6 animate-fade-slide">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[11px] font-semibold">
                <Sparkles className="w-3 h-3" />
                <span>Step 1 of 2 • Fast Setup</span>
              </div>
              <h1 className="text-xl font-bold tracking-tight">Let&apos;s get you job ready</h1>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Enter your name, then upload your resume or fill in a quick profile. Takes under 60 seconds.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1.5">Your Full Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setError('');
                  setName(e.target.value);
                }}
                placeholder="e.g. Aarav Sharma"
                className="w-full px-3.5 py-2.5 text-sm rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
              />
            </div>

            {isImporting && (
              <div className="p-3.5 rounded-[10px] border border-[#0A66C2]/30 bg-[#0A66C2]/[0.05] space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0A66C2]">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Reading your resume &amp; extracting details...</span>
                  </span>
                  <span>{importProgress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#2D3238] overflow-hidden">
                  <div
                    className="h-full bg-[#0A66C2] transition-all duration-300"
                    style={{ width: `${importProgress}%` }}
                  />
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleUploadResumePicked}
              className="hidden"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isImporting}
                onClick={() => {
                  if (!name.trim()) {
                    setError('Please enter your name before uploading your resume.');
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className="p-4 rounded-[12px] border-2 border-[#0A66C2]/35 bg-[#0A66C2]/[0.04] hover:border-[#0A66C2] text-left space-y-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="w-9 h-9 rounded-[8px] bg-[#0A66C2] text-white flex items-center justify-center">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="text-sm font-bold">Upload my resume</div>
                <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                  PDF up to 2 MB. Details, links &amp; skills auto-fill instantly.
                </p>
              </button>

              <button
                type="button"
                disabled={isImporting}
                onClick={handleOpenShortForm}
                className="p-4 rounded-[12px] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2] bg-white dark:bg-[#16191D] text-left space-y-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="w-9 h-9 rounded-[8px] bg-[#191919] dark:bg-[#252A30] text-white flex items-center justify-center">
                  <FileEdit className="w-4 h-4" />
                </div>
                <div className="text-sm font-bold">Fill my details</div>
                <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                  No resume yet? Answer a short form in under 1 minute.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* STEP 1B: SHORT FORM */}
        {step === 'form' && (
          <form
            onSubmit={handleSubmitShortForm}
            className="w-full max-w-2xl bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[14px] p-6 sm:p-7 shadow-sm space-y-5 animate-fade-slide"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">Tell us about your background</h2>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  Projects, internships &amp; certifications are completely optional.
                </p>
              </div>
              <button
                type="button"
                onClick={onBack || (() => setStep('choose'))}
                className="text-xs text-[#0A66C2] font-semibold hover:underline cursor-pointer"
              >
                Or upload PDF
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">College / University *</label>
                <input
                  type="text"
                  value={intake.education[0]?.college || ''}
                  onChange={(e) =>
                    setIntake((prev) => ({
                      ...prev,
                      education: [{ ...prev.education[0], college: e.target.value }],
                    }))
                  }
                  placeholder="e.g. NIT Surathkal / XYZ College"
                  className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Degree &amp; Branch *</label>
                <input
                  type="text"
                  value={intake.education[0]?.degree || ''}
                  onChange={(e) =>
                    setIntake((prev) => ({
                      ...prev,
                      education: [{ ...prev.education[0], degree: e.target.value }],
                    }))
                  }
                  placeholder="e.g. B.Tech CSE, B.E. ECE, BCA"
                  className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Graduation Year</label>
                <input
                  type="text"
                  value={intake.education[0]?.year || ''}
                  onChange={(e) =>
                    setIntake((prev) => ({
                      ...prev,
                      education: [{ ...prev.education[0], year: e.target.value }],
                    }))
                  }
                  placeholder="e.g. 2026"
                  className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                />
              </div>
            </div>

            <TagInput
              label="Skills * (press Enter or Add)"
              items={intake.skills.technical}
              onChange={(technical) =>
                setIntake((prev) => ({ ...prev, skills: { ...prev.skills, technical } }))
              }
              placeholder="e.g. React, Python, SQL, C++"
            />

            {/* Optional Projects */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">Projects (optional)</label>
                <button
                  type="button"
                  onClick={() =>
                    setIntake((prev) => ({
                      ...prev,
                      projects: [
                        ...prev.projects,
                        { id: `p-${Date.now()}`, title: '', techStack: '', description: '' },
                      ],
                    }))
                  }
                  className="px-2.5 py-1 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add project
                </button>
              </div>
              {intake.projects.map((proj, idx) => (
                <div
                  key={proj.id || idx}
                  className="p-3 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-medium text-[#65676B]">Project {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setIntake((prev) => ({
                          ...prev,
                          projects: prev.projects.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-[#65676B] hover:text-[#B24020] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={proj.title}
                      onChange={(e) =>
                        setIntake((prev) => ({
                          ...prev,
                          projects: prev.projects.map((p, i) =>
                            i === idx ? { ...p, title: e.target.value } : p
                          ),
                        }))
                      }
                      placeholder="Project title"
                      className="px-3 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                    />
                    <input
                      type="text"
                      value={proj.techStack}
                      onChange={(e) =>
                        setIntake((prev) => ({
                          ...prev,
                          projects: prev.projects.map((p, i) =>
                            i === idx ? { ...p, techStack: e.target.value } : p
                          ),
                        }))
                      }
                      placeholder="Tech stack"
                      className="px-3 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                    />
                  </div>
                  <input
                    type="text"
                    value={proj.description}
                    onChange={(e) =>
                      setIntake((prev) => ({
                        ...prev,
                        projects: prev.projects.map((p, i) =>
                          i === idx ? { ...p, description: e.target.value } : p
                        ),
                      }))
                    }
                    placeholder="What did you build?"
                    className="w-full px-3 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                  />
                </div>
              ))}
            </div>

            {/* Optional Internships */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">Internships (optional)</label>
                <button
                  type="button"
                  onClick={() =>
                    setIntake((prev) => ({
                      ...prev,
                      experience: [
                        ...prev.experience,
                        { id: `e-${Date.now()}`, role: '', company: '', duration: '', description: '' },
                      ],
                    }))
                  }
                  className="px-2.5 py-1 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add internship
                </button>
              </div>
              {intake.experience.map((exp, idx) => (
                <div
                  key={exp.id || idx}
                  className="p-3 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] grid grid-cols-1 sm:grid-cols-3 gap-2"
                >
                  <input
                    type="text"
                    value={exp.role}
                    onChange={(e) =>
                      setIntake((prev) => ({
                        ...prev,
                        experience: prev.experience.map((x, i) =>
                          i === idx ? { ...x, role: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="Role (e.g. SDE Intern)"
                    className="px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                  />
                  <input
                    type="text"
                    value={exp.company}
                    onChange={(e) =>
                      setIntake((prev) => ({
                        ...prev,
                        experience: prev.experience.map((x, i) =>
                          i === idx ? { ...x, company: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="Company"
                    className="px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={exp.duration}
                      onChange={(e) =>
                        setIntake((prev) => ({
                          ...prev,
                          experience: prev.experience.map((x, i) =>
                            i === idx ? { ...x, duration: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Duration"
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setIntake((prev) => ({
                          ...prev,
                          experience: prev.experience.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 text-[#65676B] hover:text-[#B24020] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <TagInput
              label="Certifications (optional)"
              items={intake.extras?.certifications || []}
              onChange={(certifications) =>
                setIntake((prev) => ({
                  ...prev,
                  extras: { ...(prev.extras || {}), certifications },
                }))
              }
              placeholder="e.g. AWS Cloud Practitioner, NPTEL"
            />

            <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] dark:border-[#2D3238]">
              <button
                type="button"
                onClick={() => setStep('choose')}
                className="px-3.5 py-2 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Next: Choose Aim Job</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: AIM JOB POPUP */}
        {step === 'aim' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="What is your aim job?"
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleCompleteWithAim}
              className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[14px] w-full max-w-md p-6 space-y-5 shadow-2xl animate-modal-in"
            >
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A66C2]">
                  <Target className="w-4 h-4" />
                  <span>Step 2 of 2</span>
                </div>
                <h2 className="text-lg font-bold">What is your aim job?</h2>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  Pick one of our AI picks for your background or enter your own dream role.
                </p>
              </div>

              {error && (
                <div className="p-2.5 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020]">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6]">
                  Suggested for your profile
                </div>
                {aimLoading ? (
                  <div className="flex items-center gap-2 text-xs text-[#65676B] py-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0A66C2]" />
                    <span>Inferring matching roles...</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {suggestedRoles.map((role) => {
                      const active = aimRole.toLowerCase() === role.toLowerCase();
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => {
                            setError('');
                            setAimRole(role);
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-[#0A66C2] text-white border-[#0A66C2]'
                              : 'bg-[#F8FAFC] dark:bg-[#111315] border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#0A66C2]'
                          }`}
                        >
                          {active && <CheckCircle2 className="w-3.5 h-3.5" />}
                          <span>{role}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Or type custom dream role</label>
                <input
                  type="text"
                  value={aimRole}
                  onChange={(e) => {
                    setError('');
                    setAimRole(e.target.value);
                  }}
                  placeholder="e.g. Frontend Developer, Embedded Engineer, Product Analyst"
                  className="w-full px-3.5 py-2.5 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(sourceMode === 'form' ? 'form' : 'choose')}
                  className="px-3.5 py-2.5 rounded-[10px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold cursor-pointer shrink-0"
                >
                  Back
                </button>
                <RocketLaunchButton
                  type="button"
                  label="Go Ready for Job"
                  launchingLabel="Igniting AI..."
                  onBeforeLaunch={() => {
                    if (!aimRole.trim()) {
                      setError('Please pick a role chip or type your aim job.');
                      return false;
                    }
                    return true;
                  }}
                  onClick={() => handleCompleteWithAim()}
                  className="flex-1"
                />
              </div>
            </form>
          </div>
        )}

        {/* STEP 3: ANIMATED AI ANALYSIS SCREEN */}
        {step === 'analyzing' && (
          <div className="w-full max-w-md bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[16px] p-8 text-center space-y-5 shadow-md animate-fade-slide">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0A66C2] to-[#004182] text-white flex items-center justify-center shadow-lg jr-mentor-float">
              <Rocket className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold">
                <TextShimmer className="text-base font-bold">
                  {ANALYSIS_MESSAGES[analysisMsgIdx]}
                </TextShimmer>
              </h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Evaluating your readiness for <strong>{aimRole}</strong> using only your real skills and experience.
              </p>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#2D3238] overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-[#0A66C2] animate-pulse" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
