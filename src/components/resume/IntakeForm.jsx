import React, { useState, useMemo, useRef } from 'react';
import {
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  RotateCcw,
  AlertCircle,
  Lightbulb,
  Lock,
  Upload,
  Loader2,
  FileCheck2,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { ParticleButton } from '@/components/ui/particle-button';
import { MAX_UPLOAD_PDF_BYTES } from '../../services/resumeApi.js';
import {
  INTAKE_STEPS,
  validateIntakeStep,
  getMissingIntakeRequirements,
  getAiStepSuggestions,
} from '../../types/resumeSchema.js';

const SOFT_SUGGESTIONS = [
  'Problem Solving',
  'Team Collaboration',
  'Communication',
  'Ownership',
  'Agile',
];

function ImportedBadge({ show }) {
  if (!show) return null;
  return (
    <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-[#057642]/10 text-[#057642] text-[10px] font-semibold">
      Imported
    </span>
  );
}

function TagInput({ label, imported = false, tags, onChange, placeholder, suggestions = [] }) {
  const [draft, setDraft] = useState('');

  const addTag = (raw) => {
    const clean = raw.trim().replace(/,$/, '');
    if (!clean) return;
    if (tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...tags, clean]);
    setDraft('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(draft);
    } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
        {label}
        <ImportedBadge show={imported} />
      </label>

      <div className="flex flex-wrap gap-1.5 p-2.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315] min-h-[44px]">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:bg-[#378FE9]/15 dark:text-[#378FE9] text-[11px] font-medium animate-fade-slide"
          >
            {tag}
            <button
              type="button"
              onClick={() => onChange(tags.filter((t) => t !== tag))}
              aria-label={`Remove ${tag}`}
              className="hover:text-[#B24020]"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => draft.trim() && addTag(draft)}
          placeholder={placeholder}
          className="flex-1 min-w-[140px] bg-transparent text-xs outline-none text-[#191919] dark:text-[#E9ECEF] placeholder:text-[#65676B]"
        />
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">Suggested:</span>
          {suggestions
            .filter((s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase()))
            .slice(0, 6)
            .map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => addTag(s)}
                className="px-2 py-0.5 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] text-[#65676B] dark:text-[#9AA0A6] hover:border-[#0A66C2] hover:text-[#0A66C2] transition-colors"
              >
                + {s}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

function StringListEditor({ label, imported = false, items, onChange, placeholder, suggestions = [] }) {
  const [draft, setDraft] = useState('');

  const addItem = (val = draft) => {
    const clean = String(val).trim();
    if (!clean) return;
    if (!items.includes(clean)) {
      onChange([...items, clean]);
    }
    if (val === draft) setDraft('');
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
        {label}
        <ImportedBadge show={imported} />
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
          className="flex-1 px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
        />
        <button
          type="button"
          onClick={() => addItem()}
          className="px-3 py-2 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium hover:border-[#0A66C2]"
        >
          Add
        </button>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions
            .filter((s) => !items.includes(s))
            .map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => addItem(s)}
                className="px-2 py-0.5 rounded-[4px] border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] text-[#65676B] hover:border-[#0A66C2] hover:text-[#0A66C2] transition-colors"
              >
                + {s}
              </button>
            ))}
        </div>
      )}
      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((item, idx) => (
            <li
              key={`${item}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[6px] bg-[#F4F2EE]/60 dark:bg-[#111315] text-xs animate-fade-slide"
            >
              <span className="truncate">{item}</span>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                aria-label="Remove item"
                className="text-[#65676B] hover:text-[#B24020] shrink-0"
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

export default function IntakeForm({
  intake,
  onChange,
  stepIndex,
  onStepChange,
  onGenerate,
  onResetToBlank,
  onImportPdf,
  isImporting = false,
  importError = '',
  importedFields = [],
  isGenerating,
  cooldownSec,
  freeResumesLeft,
  isSubscribed,
}) {
  const [stepError, setStepError] = useState('');
  const [localUploadErr, setLocalUploadErr] = useState('');
  const fileInputRef = useRef(null);
  const currentStep = INTAKE_STEPS[stepIndex] || INTAKE_STEPS[0];
  const progressPct = Math.round(((stepIndex + 1) / INTAKE_STEPS.length) * 100);
  const importedSet = useMemo(() => new Set(importedFields), [importedFields]);
  const isImported = (key) => importedSet.has(key);

  const handleFilePicked = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalUploadErr('');

    const isPdf =
      file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setLocalUploadErr('Only PDF files (.pdf) are allowed.');
      return;
    }
    if (file.size > MAX_UPLOAD_PDF_BYTES) {
      setLocalUploadErr('PDF file must be 2 MB or smaller.');
      return;
    }

    onImportPdf?.(file);
  };

  const missingRequirements = useMemo(() => getMissingIntakeRequirements(intake), [intake]);
  const allRequiredComplete = missingRequirements.length === 0;
  const aiHint = useMemo(
    () => getAiStepSuggestions(currentStep.id, intake),
    [currentStep.id, intake]
  );

  const updatePersonal = (field, value) => {
    setStepError('');
    onChange({
      ...intake,
      personal: { ...intake.personal, [field]: value },
    });
  };

  const updateTarget = (field, value) => {
    setStepError('');
    onChange({
      ...intake,
      target: { ...intake.target, [field]: value },
    });
  };

  const updateEducation = (idx, field, value) => {
    setStepError('');
    const next = intake.education.map((ed, i) => (i === idx ? { ...ed, [field]: value } : ed));
    onChange({ ...intake, education: next });
  };

  const addEducation = () => {
    onChange({
      ...intake,
      education: [
        ...intake.education,
        { id: `edu-${Date.now()}`, degree: '', college: '', year: '', cgpa: '' },
      ],
    });
  };

  const removeEducation = (idx) => {
    if (intake.education.length <= 1) return;
    onChange({
      ...intake,
      education: intake.education.filter((_, i) => i !== idx),
    });
  };

  const updateProject = (idx, field, value) => {
    setStepError('');
    const next = intake.projects.map((p, i) => (i === idx ? { ...p, [field]: value } : p));
    onChange({ ...intake, projects: next });
  };

  const addProject = () => {
    onChange({
      ...intake,
      projects: [
        ...intake.projects,
        { id: `proj-${Date.now()}`, title: '', techStack: '', description: '', link: '' },
      ],
    });
  };

  const removeProject = (idx) => {
    if (intake.projects.length <= 1) return;
    onChange({
      ...intake,
      projects: intake.projects.filter((_, i) => i !== idx),
    });
  };

  const updateExperience = (idx, field, value) => {
    setStepError('');
    const next = intake.experience.map((ex, i) => (i === idx ? { ...ex, [field]: value } : ex));
    onChange({ ...intake, experience: next });
  };

  const addExperience = () => {
    onChange({
      ...intake,
      experience: [
        ...intake.experience,
        { id: `exp-${Date.now()}`, company: '', role: '', duration: '', description: '' },
      ],
    });
  };

  const removeExperience = (idx) => {
    onChange({
      ...intake,
      experience: intake.experience.filter((_, i) => i !== idx),
    });
  };

  const handleNext = () => {
    const err = validateIntakeStep(currentStep.id, intake);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError('');
    onStepChange(Math.min(INTAKE_STEPS.length - 1, stepIndex + 1));
  };

  const handlePrev = () => {
    setStepError('');
    onStepChange(Math.max(0, stepIndex - 1));
  };

  const handleApplySuggestionChip = (chip) => {
    if (currentStep.id === 'target') {
      updateTarget('role', chip);
    } else if (currentStep.id === 'skills') {
      const cur = intake.skills.technical;
      if (!cur.some((t) => t.toLowerCase() === chip.toLowerCase())) {
        onChange({ ...intake, skills: { ...intake.skills, technical: [...cur, chip] } });
      }
    }
  };

  const outOfFreeCredits = !isSubscribed && freeResumesLeft <= 0;

  return (
    <div className="flex flex-col h-full">
      {/* Progress Bar & Step Pills */}
      <div className="px-4 py-3 border-b border-[#E0DFDC] dark:border-[#2D3238] space-y-2.5 bg-[#F8FAFC] dark:bg-[#16191D]">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
            Step {stepIndex + 1} of {INTAKE_STEPS.length}: {currentStep.label}
          </span>
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-semibold text-[#0A66C2] dark:text-[#378FE9]">
              {progressPct}%
            </span>
            <button
              type="button"
              onClick={onResetToBlank}
              title="Clear form fields"
              className="text-[11px] text-[#65676B] hover:text-[#191919] dark:hover:text-[#E9ECEF] inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Clear
            </button>
          </div>
        </div>

        {/* Visual Progress Track */}
        <div className="h-1 w-full rounded-full bg-[#E0DFDC] dark:bg-[#2D3238] overflow-hidden">
          <div
            className="h-full bg-[#0A66C2] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Clickable Step Navigation */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {INTAKE_STEPS.map((s, idx) => {
            const active = idx === stepIndex;
            const hasMissing = missingRequirements.some((m) => m.stepId === s.id);
            const completed = !hasMissing && idx < 5;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setStepError('');
                  onStepChange(idx);
                }}
                className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium shrink-0 inline-flex items-center gap-1 transition-all ${
                  active
                    ? 'bg-[#191919] text-white dark:bg-[#E9ECEF] dark:text-[#191919]'
                    : completed
                      ? 'bg-[#057642]/10 text-[#057642]'
                      : 'text-[#65676B] dark:text-[#9AA0A6] hover:bg-white dark:hover:bg-[#1B1F23]'
                }`}
              >
                {completed && <Check className="w-2.5 h-2.5" />}
                <span>{s.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Body */}
      <div key={currentStep.id} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 animate-fade-slide">
        {/* Review Imported Banner */}
        {importedFields.length > 0 && (
          <div className="p-2.5 rounded-[6px] border border-[#057642]/30 bg-[#057642]/[0.07] text-xs text-[#057642] flex items-center gap-2 animate-fade-slide">
            <FileCheck2 className="w-4 h-4 shrink-0" />
            <span className="font-medium">
              Resume imported — review your extracted details before generating.
            </span>
          </div>
        )}

        {/* Section Guidance Callout */}
        <div className="p-3 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] border-l-[3px] border-l-[#0A66C2] bg-[#F8FAFC] dark:bg-[#16191D] space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#191919] dark:text-[#E9ECEF]">
            <Lightbulb className="w-3.5 h-3.5 text-[#0A66C2] shrink-0" />
            <span>{aiHint.title}</span>
          </div>
          <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] leading-relaxed">
            {aiHint.tip}
          </p>
          {aiHint.chips?.length > 0 && (currentStep.id === 'target' || currentStep.id === 'skills') && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {aiHint.chips.map((chip) => {
                const alreadyAdded =
                  currentStep.id === 'skills' &&
                  intake.skills.technical.some((t) => t.toLowerCase() === chip.toLowerCase());
                return (
                  <button
                    key={chip}
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() => handleApplySuggestionChip(chip)}
                    className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium border inline-flex items-center gap-1 transition-colors ${
                      alreadyAdded
                        ? 'border-[#057642]/30 bg-[#057642]/10 text-[#057642]'
                        : 'border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] text-[#191919] dark:text-[#E9ECEF] hover:border-[#0A66C2] hover:text-[#0A66C2]'
                    }`}
                  >
                    {alreadyAdded ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>{chip}</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>{chip}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {aiHint.promptStarters?.length > 0 && (
            <div className="space-y-1 pt-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#65676B]">
                Example phrasing (click to use in Project 1):
              </div>
              {aiHint.promptStarters.map((starter, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => {
                    const first = intake.projects[0];
                    if (first && !first.description.trim()) {
                      updateProject(0, 'description', starter);
                    }
                  }}
                  className="block w-full text-left px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] text-[#191919] dark:text-[#E9ECEF] hover:border-[#0A66C2] transition-colors"
                >
                  &ldquo;{starter}&rdquo;
                </button>
              ))}
            </div>
          )}
        </div>

        {stepError && (
          <div className="p-2.5 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2 animate-fade-slide">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{stepError}</span>
          </div>
        )}

        {/* STEP 1: PERSONAL */}
        {currentStep.id === 'personal' && (
          <div className="space-y-3">
            {/* Optional PDF Upload for Fast Auto-Fill (First Question) */}
            <div className="p-3.5 rounded-[8px] border border-[#0A66C2]/30 dark:border-[#378FE9]/30 bg-[#0A66C2]/[0.04] dark:bg-[#378FE9]/[0.07] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                    <span>Upload a resume for fast setup</span>
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:bg-[#378FE9]/15 dark:text-[#378FE9] text-[10px] font-semibold">
                      <Zap className="w-2.5 h-2.5" />
                      Fast
                    </span>
                  </div>
                  <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                    Optional • Max 2 MB PDF • Auto-fills your answers without using credits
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
                  className="px-3 py-1.5 rounded-[6px] bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#0A66C2] disabled:opacity-60 text-[#191919] dark:text-[#E9ECEF] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Extracting...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5 text-[#0A66C2]" />
                      Upload Resume (PDF)
                    </>
                  )}
                </button>
              </div>
              {(localUploadErr || importError) && (
                <div className="text-[11px] text-[#B24020] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{localUploadErr || importError}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  Full Name *<ImportedBadge show={isImported('personal.name')} />
                </label>
                <input
                  type="text"
                  value={intake.personal.name}
                  onChange={(e) => updatePersonal('name', e.target.value)}
                  placeholder="Full name"
                  className={`w-full px-3 py-2 text-xs rounded-[8px] border bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2] ${
                    isImported('personal.name')
                      ? 'border-[#057642]/50'
                      : 'border-[#E0DFDC] dark:border-[#2D3238]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Email *<ImportedBadge show={isImported('personal.email')} />
                </label>
                <input
                  type="email"
                  value={intake.personal.email}
                  onChange={(e) => updatePersonal('email', e.target.value)}
                  placeholder="e.g. name@example.com"
                  className={`w-full px-3 py-2 text-xs rounded-[8px] border bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2] ${
                    isImported('personal.email')
                      ? 'border-[#057642]/50'
                      : 'border-[#E0DFDC] dark:border-[#2D3238]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Phone *<ImportedBadge show={isImported('personal.phone')} />
                </label>
                <input
                  type="text"
                  value={intake.personal.phone}
                  onChange={(e) => updatePersonal('phone', e.target.value)}
                  placeholder="+91 98765 43210"
                  className={`w-full px-3 py-2 text-xs rounded-[8px] border bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2] ${
                    isImported('personal.phone')
                      ? 'border-[#057642]/50'
                      : 'border-[#E0DFDC] dark:border-[#2D3238]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  City *<ImportedBadge show={isImported('personal.city')} />
                </label>
                <input
                  type="text"
                  value={intake.personal.city}
                  onChange={(e) => updatePersonal('city', e.target.value)}
                  placeholder="Bengaluru, Karnataka"
                  className={`w-full px-3 py-2 text-xs rounded-[8px] border bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2] ${
                    isImported('personal.city')
                      ? 'border-[#057642]/50'
                      : 'border-[#E0DFDC] dark:border-[#2D3238]'
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1">
                  LinkedIn URL<ImportedBadge show={isImported('personal.linkedin')} />
                </label>
                <input
                  type="url"
                  value={intake.personal.linkedin}
                  onChange={(e) => updatePersonal('linkedin', e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className={`w-full px-2.5 py-2 text-xs rounded-[8px] border bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2] ${
                    isImported('personal.linkedin')
                      ? 'border-[#057642]/50'
                      : 'border-[#E0DFDC] dark:border-[#2D3238]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  GitHub URL<ImportedBadge show={isImported('personal.github')} />
                </label>
                <input
                  type="url"
                  value={intake.personal.github}
                  onChange={(e) => updatePersonal('github', e.target.value)}
                  placeholder="https://github.com/..."
                  className={`w-full px-2.5 py-2 text-xs rounded-[8px] border bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2] ${
                    isImported('personal.github')
                      ? 'border-[#057642]/50'
                      : 'border-[#E0DFDC] dark:border-[#2D3238]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Portfolio URL<ImportedBadge show={isImported('personal.portfolio')} />
                </label>
                <input
                  type="url"
                  value={intake.personal.portfolio}
                  onChange={(e) => updatePersonal('portfolio', e.target.value)}
                  placeholder="https://yourportfolio.dev"
                  className={`w-full px-2.5 py-2 text-xs rounded-[8px] border bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2] ${
                    isImported('personal.portfolio')
                      ? 'border-[#057642]/50'
                      : 'border-[#E0DFDC] dark:border-[#2D3238]'
                  }`}
                />
              </div>
            </div>

            {intake.personal.name.trim().length > 0 && (
              <div className="p-3 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] flex flex-wrap items-center justify-between gap-2 animate-fade-slide">
                <div className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  Hi <span className="font-semibold text-[#191919] dark:text-[#E9ECEF]">{intake.personal.name.trim()}</span>, submit your details to go to the next question.
                </div>
                <ParticleButton
                  type="button"
                  size="sm"
                  variant="default"
                  successDuration={500}
                  onSuccess={handleNext}
                  className="bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold px-4 h-8 rounded-[6px] cursor-pointer"
                >
                  Submit
                </ParticleButton>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: TARGET ROLE & JD */}
        {currentStep.id === 'target' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">
                Target Role *<ImportedBadge show={isImported('target.role')} />
              </label>
              <input
                type="text"
                value={intake.target.role}
                onChange={(e) => updateTarget('role', e.target.value)}
                placeholder="e.g. Software Development Engineer, Frontend Developer"
                className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium">
                  Paste Job Description (optional, recommended for ATS tailoring)
                </label>
                <span className="text-[11px] text-[#65676B]">
                  {intake.target.jobDescription.length} chars
                </span>
              </div>
              <textarea
                rows={6}
                value={intake.target.jobDescription}
                onChange={(e) => updateTarget('jobDescription', e.target.value)}
                placeholder="Paste the job requirements/responsibilities here so AI aligns your summary, skills, and project descriptions for MNC ATS filters..."
                className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
              />
            </div>
          </div>
        )}

        {/* STEP 3: EDUCATION */}
        {currentStep.id === 'education' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Degree, College, and Year are required.<ImportedBadge show={isImported('education')} />
              </p>
              <button
                type="button"
                onClick={addEducation}
                className="px-3 py-1.5 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center gap-1 hover:border-[#0A66C2]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add education
              </button>
            </div>

            {intake.education.map((ed, idx) => (
              <div
                key={ed.id || idx}
                className="p-3.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0A66C2]">
                    Education {idx + 1}
                  </span>
                  {intake.education.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeEducation(idx)}
                      aria-label="Remove education"
                      className="text-[#65676B] hover:text-[#B24020]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={ed.degree}
                  onChange={(e) => updateEducation(idx, 'degree', e.target.value)}
                  placeholder="Degree * (e.g. B.Tech in Computer Science)"
                  className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                />
                <input
                  type="text"
                  value={ed.college}
                  onChange={(e) => updateEducation(idx, 'college', e.target.value)}
                  placeholder="College / University *"
                  className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={ed.year}
                    onChange={(e) => updateEducation(idx, 'year', e.target.value)}
                    placeholder="Year * (e.g. 2023 - 2027)"
                    className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                  />
                  <input
                    type="text"
                    value={ed.cgpa}
                    onChange={(e) => updateEducation(idx, 'cgpa', e.target.value)}
                    placeholder="CGPA / % (e.g. 8.4 / 10)"
                    className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* STEP 4: SKILLS */}
        {currentStep.id === 'skills' && (
          <div className="space-y-4">
            <TagInput
              label="Technical Skills * (press Enter or comma)"
              imported={isImported('skills.technical')}
              tags={intake.skills.technical}
              onChange={(technical) => {
                setStepError('');
                onChange({ ...intake, skills: { ...intake.skills, technical } });
              }}
              placeholder="Type a skill e.g. React, Python, SQL..."
            />
            <TagInput
              label="Soft Skills"
              imported={isImported('skills.soft')}
              tags={intake.skills.soft}
              onChange={(soft) => {
                setStepError('');
                onChange({ ...intake, skills: { ...intake.skills, soft } });
              }}
              placeholder="Type a soft skill e.g. Leadership..."
              suggestions={SOFT_SUGGESTIONS}
            />
          </div>
        )}

        {/* STEP 5: PROJECTS */}
        {currentStep.id === 'projects' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Title, Tech Stack, and Description are required. AI expands brief notes into MNC-grade bullets.
                <ImportedBadge show={isImported('projects')} />
              </p>
              <button
                type="button"
                onClick={addProject}
                className="px-3 py-1.5 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center gap-1 hover:border-[#0A66C2] shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add project
              </button>
            </div>

            {intake.projects.map((proj, idx) => (
              <div
                key={proj.id || idx}
                className="p-3.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0A66C2]">
                    Project {idx + 1}
                  </span>
                  {intake.projects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeProject(idx)}
                      aria-label="Remove project"
                      className="text-[#65676B] hover:text-[#B24020]"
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
                  className="w-full px-3 py-2 text-xs font-semibold rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={proj.techStack}
                    onChange={(e) => updateProject(idx, 'techStack', e.target.value)}
                    placeholder="Tech stack * (e.g. React, Node.js, SQL)"
                    className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                  />
                  <input
                    type="url"
                    value={proj.link}
                    onChange={(e) => updateProject(idx, 'link', e.target.value)}
                    placeholder="GitHub or Live link (optional)"
                    className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                  />
                </div>
                <textarea
                  rows={3}
                  value={proj.description}
                  onChange={(e) => updateProject(idx, 'description', e.target.value)}
                  placeholder="Explain what your project does & any real metrics *. Even 1-2 brief lines will be polished by AI into MNC-ready engineering bullets..."
                  className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                />
              </div>
            ))}
          </div>
        )}

        {/* STEP 6: INTERNSHIPS / EXPERIENCE */}
        {currentStep.id === 'experience' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Optional for freshers. Add internships, part-time roles, or training cohorts.
                <ImportedBadge show={isImported('experience')} />
              </p>
              <button
                type="button"
                onClick={addExperience}
                className="px-3 py-1.5 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center gap-1 shrink-0 hover:border-[#0A66C2]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add experience
              </button>
            </div>

            {intake.experience.length === 0 ? (
              <div className="p-5 rounded-[8px] border border-dashed border-[#E0DFDC] dark:border-[#2D3238] text-center space-y-2">
                <div className="text-xs font-medium">No internship added yet (Fresher mode)</div>
                <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                  That is completely fine — AI will highlight your Projects, Skills, and Education. Or click &quot;Add experience&quot; above.
                </p>
              </div>
            ) : (
              intake.experience.map((ex, idx) => (
                <div
                  key={ex.id || idx}
                  className="p-3.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0A66C2]">
                      Experience {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeExperience(idx)}
                      aria-label="Remove experience"
                      className="text-[#65676B] hover:text-[#B24020]"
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
                      className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                    />
                    <input
                      type="text"
                      value={ex.role}
                      onChange={(e) => updateExperience(idx, 'role', e.target.value)}
                      placeholder="Role / Title"
                      className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                    />
                  </div>
                  <input
                    type="text"
                    value={ex.duration}
                    onChange={(e) => updateExperience(idx, 'duration', e.target.value)}
                    placeholder="Duration (e.g. May 2025 - Jul 2025)"
                    className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                  />
                  <textarea
                    rows={3}
                    value={ex.description}
                    onChange={(e) => updateExperience(idx, 'description', e.target.value)}
                    placeholder="What you built, fixed, or shipped..."
                    className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                  />
                </div>
              ))
            )}
          </div>
        )}

        {/* STEP 7: EXTRAS */}
        {currentStep.id === 'extras' && (
          <div className="space-y-4">
            <StringListEditor
              label="Certifications (optional)"
              imported={isImported('extras.certifications')}
              items={intake.extras.certifications}
              onChange={(certifications) =>
                onChange({ ...intake, extras: { ...intake.extras, certifications } })
              }
              placeholder="e.g. AWS Cloud Practitioner (2025)"
              suggestions={aiHint.chips?.slice(0, 1)}
            />
            <StringListEditor
              label="Achievements (optional)"
              imported={isImported('extras.achievements')}
              items={intake.extras.achievements}
              onChange={(achievements) =>
                onChange({ ...intake, extras: { ...intake.extras, achievements } })
              }
              placeholder="e.g. Finalist at Smart India Hackathon 2025"
              suggestions={aiHint.chips?.slice(1)}
            />
            <StringListEditor
              label="Extracurricular (optional)"
              imported={isImported('extras.extracurricular')}
              items={intake.extras.extracurricular}
              onChange={(extracurricular) =>
                onChange({ ...intake, extras: { ...intake.extras, extracurricular } })
              }
              placeholder="e.g. Technical Lead, University Coding Club"
            />
          </div>
        )}

        {/* Missing Required Fields Checklist */}
        {!allRequiredComplete && (
          <div className="p-3 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#16191D] space-y-1.5">
            <div className="text-[11px] font-semibold text-[#191919] dark:text-[#E9ECEF] flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-[#65676B]" />
              <span>Required before generating ({missingRequirements.length} remaining):</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {missingRequirements.map((req) => (
                <button
                  key={req.label}
                  type="button"
                  onClick={() => {
                    const idx = INTAKE_STEPS.findIndex((s) => s.id === req.stepId);
                    if (idx >= 0) onStepChange(idx);
                  }}
                  className="px-2 py-0.5 rounded-full bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] text-[10px] font-medium text-[#65676B] hover:border-[#0A66C2] hover:text-[#0A66C2] transition-colors"
                >
                  {req.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Footer: Prev / Next (Steps 1-6) + Generate (Final Step 7) */}
      <div className="p-3.5 border-t border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={handlePrev}
          disabled={stepIndex === 0}
          className="px-3 py-1.5 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 hover:border-[#191919] cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Back
        </button>

        {stepIndex < INTAKE_STEPS.length - 1 ? (
          <ParticleButton
            type="button"
            size="sm"
            successDuration={450}
            onSuccess={handleNext}
            showIcon={false}
            className="px-4 py-2 h-auto rounded-[6px] bg-[#191919] hover:bg-[#191919]/90 dark:bg-[#E9ECEF] dark:hover:bg-[#E9ECEF]/90 text-white dark:text-[#191919] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Submit &amp; Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </ParticleButton>
        ) : (
          <ParticleButton
            type="button"
            size="sm"
            successDuration={450}
            onClick={onGenerate}
            showIcon={false}
            disabled={isGenerating || cooldownSec > 0 || (!outOfFreeCredits && !allRequiredComplete)}
            className="px-4 py-2 h-auto rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <span>
                  {cooldownSec > 0
                    ? `Wait ${cooldownSec}s`
                    : outOfFreeCredits
                      ? 'Unlock Unlimited Resumes'
                      : !allRequiredComplete
                        ? `Fill ${missingRequirements.length} more to generate`
                        : 'Generate ATS Resume'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </ParticleButton>
        )}
      </div>
    </div>
  );
}
