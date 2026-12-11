import React, { useState, useRef } from 'react';
import { Upload, Loader2, AlertCircle, CheckCircle2, X, Plus } from 'lucide-react';
import { ParticleButton } from '@/components/ui/particle-button';
import { createEmptyIntakeData } from '../types/resumeSchema.js';
import { importResumePdf, MAX_UPLOAD_PDF_BYTES } from '../services/resumeApi.js';
import { useApp } from '../context/AppContext.jsx';

const RESUME_INTAKE_STORAGE_KEY = 'jobready_resume_intake_v3';

function loadInitialIntake() {
  try {
    const raw = localStorage.getItem(RESUME_INTAKE_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return createEmptyIntakeData();
}

const SUGGESTED_SKILLS = [
  'JavaScript',
  'React',
  'Node.js',
  'Python',
  'SQL',
  'Java',
  'TypeScript',
  'Git',
];

export default function OnboardingGate() {
  const { completeOnboarding, syncStudentFromIntake, addToast } = useApp();

  const [stage, setStage] = useState('button'); // 'button' | 'name' | 'questions' | 'details'
  const [isAnimating, setIsAnimating] = useState(false);
  const [intake, setIntake] = useState(loadInitialIntake);
  const [skillDraft, setSkillDraft] = useState('');
  const [certDraft, setCertDraft] = useState('');
  const [error, setError] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState(false);
  const fileInputRef = useRef(null);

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

  const updateEducation0 = (field, value) => {
    setError('');
    setIntake((prev) => {
      const list = prev.education?.length ? [...prev.education] : [{ id: 'edu-1', degree: '', college: '', year: '', cgpa: '' }];
      list[0] = { ...list[0], [field]: value };
      return { ...prev, education: list };
    });
  };

  const updateProject0 = (field, value) => {
    setError('');
    setIntake((prev) => {
      const list = prev.projects?.length ? [...prev.projects] : [{ id: 'proj-1', title: '', techStack: '', description: '', link: '' }];
      list[0] = { ...list[0], [field]: value };
      return { ...prev, projects: list };
    });
  };

  const addSkill = (raw) => {
    const clean = String(raw || '').trim().replace(/,$/, '');
    if (!clean) return;
    setError('');
    setIntake((prev) => {
      const current = prev.skills?.technical || [];
      if (current.some((s) => s.toLowerCase() === clean.toLowerCase())) return prev;
      return {
        ...prev,
        skills: { ...prev.skills, technical: [...current, clean] },
      };
    });
    setSkillDraft('');
  };

  const removeSkill = (skill) => {
    setIntake((prev) => ({
      ...prev,
      skills: {
        ...prev.skills,
        technical: (prev.skills?.technical || []).filter((s) => s !== skill),
      },
    }));
  };

  const handleFilePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');

    const isPdf =
      file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Only PDF files (.pdf) are allowed.');
      return;
    }
    if (file.size > MAX_UPLOAD_PDF_BYTES) {
      setError('PDF file must be 2 MB or smaller.');
      return;
    }

    setIsImporting(true);
    try {
      const result = await importResumePdf(file);
      const mergedIntake = {
        ...result.intake,
        personal: {
          ...result.intake.personal,
          name: result.intake.personal?.name?.trim() || intake.personal.name,
        },
      };
      setIntake(mergedIntake);
      setImportSuccess(true);
      addToast('Resume imported. Review your details below.', { type: 'success' });
    } catch (err) {
      setError(err?.message || 'Could not read this PDF. Please fill in your details manually.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleSubmitName = () => {
    if (!intake.personal.name.trim()) {
      setError('Please enter your name.');
      return;
    }
    setError('');
    setStage('questions');
  };

  const handleSubmitQuestions = () => {
    const email = intake.personal.email?.trim() || '';
    const phone = intake.personal.phone?.trim() || '';
    const city = intake.personal.city?.trim() || '';
    const role = intake.target.role?.trim() || '';
    const edu = intake.education?.[0] || {};
    const skills = intake.skills?.technical || [];

    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!phone) {
      setError('Please enter your phone number.');
      return;
    }
    if (!city) {
      setError('Please enter your city.');
      return;
    }
    if (!role) {
      setError('Please enter your target job role.');
      return;
    }
    if (!edu.degree?.trim() || !edu.college?.trim() || !edu.year?.trim()) {
      setError('Please enter your Degree, College, and Year.');
      return;
    }
    if (skills.length === 0) {
      setError('Please add at least one technical skill.');
      return;
    }

    setError('');
    setStage('details');
  };

  const handleFinishOnboarding = () => {
    const proj = intake.projects?.[0] || {};
    if (!proj.title?.trim() || !proj.techStack?.trim() || !proj.description?.trim()) {
      setError('Please complete your project title, tech stack, and description.');
      return;
    }

    let finalIntake = intake;
    if (certDraft.trim()) {
      const existingCerts = intake.extras?.certifications || [];
      if (!existingCerts.includes(certDraft.trim())) {
        finalIntake = {
          ...intake,
          extras: {
            ...intake.extras,
            certifications: [...existingCerts, certDraft.trim()],
          },
        };
      }
    }

    try {
      localStorage.setItem(RESUME_INTAKE_STORAGE_KEY, JSON.stringify(finalIntake));
    } catch {
      // ignore storage errors
    }

    syncStudentFromIntake(finalIntake);
    completeOnboarding();
  };

  // Pure entry screen: only the ParticleButton on the entire page
  if (stage === 'button') {
    return (
      <div className="min-h-screen w-full bg-white dark:bg-[#09090b] flex items-center justify-center p-4">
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

  const edu0 = intake.education?.[0] || { degree: '', college: '', year: '', cgpa: '' };
  const proj0 = intake.projects?.[0] || { title: '', techStack: '', description: '', link: '' };
  const technicalSkills = intake.skills?.technical || [];

  return (
    <div className="min-h-screen w-full bg-white dark:bg-[#09090b] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="JobReady Onboarding"
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      >
        <div className="bg-white dark:bg-[#18181b] border border-[#e4e4e7] dark:border-[#27272a] rounded-xl w-full max-w-lg shadow-2xl overflow-hidden my-auto animate-modal-in">
          {/* STAGE 1: NAME POPUP */}
          {stage === 'name' && (
            <div className="p-6 space-y-5">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-[#09090b] dark:text-[#fafafa]">
                  Welcome to JobReady
                </h2>
                <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
                  Enter your full name to get started.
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

          {/* STAGE 2: 4 QUESTIONS TOGETHER + UPLOAD RESUME OPTION */}
          {stage === 'questions' && (
            <div className="p-6 space-y-4 max-h-[88vh] overflow-y-auto animate-fade-slide">
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa]">
                  Step 1 of 2
                </div>
                <h2 className="text-base font-semibold text-[#09090b] dark:text-[#fafafa]">
                  Hi {intake.personal.name.trim()}, tell us about yourself
                </h2>
                <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
                  Upload your resume for fast auto-fill or answer these 4 quick questions.
                </p>
              </div>

              {/* Upload Resume Option */}
              <div className="p-3 rounded-lg border border-[#e4e4e7] dark:border-[#27272a] bg-[#f4f4f5]/60 dark:bg-[#27272a]/40 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">
                    Upload a resume for fast setup
                  </div>
                  <div className="text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                    Optional PDF (max 2 MB) to auto-fill all details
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
                      <span>Upload Resume</span>
                    </>
                  )}
                </button>
              </div>

              {importSuccess && (
                <div className="p-2.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Resume details extracted. Review and continue.</span>
                </div>
              )}

              {error && (
                <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Question 1: Email & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">1. Email *</label>
                  <input
                    type="email"
                    value={intake.personal.email}
                    onChange={(e) => updatePersonal('email', e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Phone *</label>
                  <input
                    type="text"
                    value={intake.personal.phone}
                    onChange={(e) => updatePersonal('phone', e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
              </div>

              {/* Question 2: City & Target Role */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">2. City *</label>
                  <input
                    type="text"
                    value={intake.personal.city}
                    onChange={(e) => updatePersonal('city', e.target.value)}
                    placeholder="e.g. Bengaluru"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Target Role *</label>
                  <input
                    type="text"
                    value={intake.target.role}
                    onChange={(e) => updateTarget('role', e.target.value)}
                    placeholder="e.g. Software Developer"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
              </div>

              {/* Question 3: Education */}
              <div className="space-y-2">
                <label className="block text-xs font-medium">3. Education *</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={edu0.degree}
                    onChange={(e) => updateEducation0('degree', e.target.value)}
                    placeholder="Degree (e.g. B.Tech CSE)"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                  <input
                    type="text"
                    value={edu0.college}
                    onChange={(e) => updateEducation0('college', e.target.value)}
                    placeholder="College / University"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                  <input
                    type="text"
                    value={edu0.year}
                    onChange={(e) => updateEducation0('year', e.target.value)}
                    placeholder="Year (e.g. 2023-2027)"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
              </div>

              {/* Question 4: Technical Skills */}
              <div className="space-y-2">
                <label className="block text-xs font-medium">
                  4. Technical Skills * (press Enter or comma)
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b] min-h-[40px]">
                  {technicalSkills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f4f4f5] dark:bg-[#27272a] text-[11px] font-medium"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => removeSkill(skill)}
                        aria-label={`Remove ${skill}`}
                        className="text-[#71717a] hover:text-[#09090b] dark:hover:text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={skillDraft}
                    onChange={(e) => setSkillDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addSkill(skillDraft);
                      }
                    }}
                    onBlur={() => skillDraft.trim() && addSkill(skillDraft)}
                    placeholder="React, Python, SQL..."
                    className="flex-1 min-w-[120px] bg-transparent text-xs outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_SKILLS.filter(
                    (s) => !technicalSkills.some((t) => t.toLowerCase() === s.toLowerCase())
                  )
                    .slice(0, 6)
                    .map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addSkill(s)}
                        className="px-2 py-0.5 rounded border border-[#e4e4e7] dark:border-[#27272a] text-[11px] text-[#71717a] hover:text-[#09090b] dark:hover:text-white inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        {s}
                      </button>
                    ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#e4e4e7] dark:border-[#27272a]">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStage('name');
                  }}
                  className="px-3 py-2 rounded-md border border-[#e4e4e7] dark:border-[#27272a] text-xs font-medium cursor-pointer"
                >
                  Back
                </button>
                <ParticleButton
                  type="button"
                  variant="default"
                  successDuration={550}
                  onSuccess={handleSubmitQuestions}
                  className="cursor-pointer"
                >
                  Submit &amp; Continue
                </ParticleButton>
              </div>
            </div>
          )}

          {/* STAGE 3: FINAL DETAILS BEFORE DASHBOARD */}
          {stage === 'details' && (
            <div className="p-6 space-y-4 max-h-[88vh] overflow-y-auto animate-fade-slide">
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa]">
                  Step 2 of 2 — Almost ready for your Dashboard
                </div>
                <h2 className="text-base font-semibold text-[#09090b] dark:text-[#fafafa]">
                  Add your main project &amp; links
                </h2>
                <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
                  Complete these final details so your dashboard and resume builder are ready.
                </p>
              </div>

              {error && (
                <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Project Title *</label>
                  <input
                    type="text"
                    value={proj0.title}
                    onChange={(e) => updateProject0('title', e.target.value)}
                    placeholder="e.g. Smart Expense Tracker"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tech Stack *</label>
                  <input
                    type="text"
                    value={proj0.techStack}
                    onChange={(e) => updateProject0('techStack', e.target.value)}
                    placeholder="e.g. React, Node.js, PostgreSQL"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Project Description *
                  </label>
                  <textarea
                    rows={3}
                    value={proj0.description}
                    onChange={(e) => updateProject0('description', e.target.value)}
                    placeholder="What you built and any real results..."
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">GitHub URL (optional)</label>
                  <input
                    type="url"
                    value={intake.personal.github}
                    onChange={(e) => updatePersonal('github', e.target.value)}
                    placeholder="https://github.com/..."
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Certificate (optional)
                  </label>
                  <input
                    type="text"
                    value={certDraft}
                    onChange={(e) => setCertDraft(e.target.value)}
                    placeholder="e.g. AWS Cloud Practitioner"
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#e4e4e7] dark:border-[#27272a] bg-white dark:bg-[#09090b]"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#e4e4e7] dark:border-[#27272a]">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStage('questions');
                  }}
                  className="px-3 py-2 rounded-md border border-[#e4e4e7] dark:border-[#27272a] text-xs font-medium cursor-pointer"
                >
                  Back
                </button>
                <ParticleButton
                  type="button"
                  variant="default"
                  successDuration={650}
                  onSuccess={handleFinishOnboarding}
                  className="cursor-pointer"
                >
                  Go to Dashboard
                </ParticleButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
