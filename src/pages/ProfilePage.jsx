import React, { useState } from 'react';
import {
  MapPin,
  GraduationCap,
  Target,
  Plus,
  X,
  CheckSquare,
  Square,
  ExternalLink,
  Crown,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';

export default function ProfilePage() {
  const navigate = useNavigate();
  const {
    student,
    setStudent,
    togglePlanItem,
    darkMode,
    setDarkMode,
    presenterMode,
    setPresenterMode,
    addToast,
    subscription,
    planId,
    resumeQuota,
    jobApplyQuota,
    isSubscribed,
    freeResumesLeft,
    openUpgradeModal,
  } = useApp();

  const [newSkill, setNewSkill] = useState('');

  const handleAddSkill = (e) => {
    e.preventDefault();
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    if (student.skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setNewSkill('');
      return;
    }
    setStudent((prev) => ({ ...prev, skills: [...prev.skills, trimmed] }));
    setNewSkill('');
    addToast(`Added ${trimmed} to your skills (Jobs match updated)`);
  };

  const handleRemoveSkill = (skill) => {
    setStudent((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skill),
    }));
  };

  return (
    <div className="max-w-4xl mx-auto px-4 lg:px-6 py-5 space-y-4">
      {/* Header Card */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-[#0A66C2] to-[#004182]" />
        <div className="px-6 pb-6">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
            <div className="w-20 h-20 rounded-full bg-[#0A66C2] text-white text-2xl font-bold flex items-center justify-center border-4 border-white dark:border-[#1B1F23]">
              {student.initials}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <span className="px-3 py-1 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-xs font-semibold">
                Readiness {student.readinessScore}/100
              </span>
              <span className="px-3 py-1 rounded-full bg-[#057642]/10 text-[#057642] text-xs font-semibold">
                Day {student.programDay} of {student.programTotalDays}
              </span>
            </div>
          </div>

          <div className="mt-3 space-y-1">
            <h1 className="text-xl font-bold">{student.name}</h1>
            <p className="text-sm text-[#191919] dark:text-[#E9ECEF]">
              {student.headline}
              {student.college ? ` - ${student.college}` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#65676B] dark:text-[#9AA0A6] pt-1">
              {student.location && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {student.location}
                </span>
              )}
              {student.targetRole && (
                <span className="flex items-center gap-1">
                  <Target className="w-3.5 h-3.5" />
                  Target role: {student.targetRole}
                </span>
              )}
              {student.cgpa && (
                <span className="flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5" />
                  CGPA: {student.cgpa}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 mt-4 text-xs">
            {[
              { label: 'GitHub', url: student.github },
              { label: 'LinkedIn', url: student.linkedin },
              { label: 'Portfolio', url: student.portfolio },
            ]
              .filter((l) => Boolean(l.url))
              .map((link) => (
              <a
                key={link.label}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#0A66C2] font-medium flex items-center gap-1"
              >
                {link.label}
                <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Plan & Upgrade Card */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold">
              Current Plan: {subscription?.planName || 'Free Starter'}
              {subscription?.priceInr > 0 ? ` (₹${subscription.priceInr}/mo)` : ''}
            </h2>
          </div>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            Resumes: {isSubscribed ? 'Unlimited' : `${freeResumesLeft}/${resumeQuota?.limit ?? 2} left`} •
            Jobs &amp; Internships: {jobApplyQuota?.remaining ?? 2}/{jobApplyQuota?.limit ?? 2} left this month
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/upgrade')}
            className="px-4 py-2 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold hover:border-[#0A66C2] cursor-pointer"
          >
            Compare Plans
          </button>
          <button
            type="button"
            onClick={() => openUpgradeModal('upgrade')}
            className="px-4 py-2 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold cursor-pointer"
          >
            {planId === 'pro_400' ? 'Manage Plan' : 'Upgrade Plan'}
          </button>
        </div>
      </div>

      {/* Skills Card (synced with Jobs match calculation) */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Skills</h2>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
              Used to compute your match percentage on the Jobs page
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {student.skills.length === 0 ? (
            <span className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
              No skills added yet. Add skills below or in the Resume Builder.
            </span>
          ) : (
            student.skills.map((skill) => (
              <span
                key={skill}
                className="px-3 py-1 rounded-full bg-[#F4F2EE] dark:bg-[#252A30] text-xs font-medium flex items-center gap-1.5"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSkill(skill)}
                  aria-label={`Remove ${skill}`}
                  className="text-[#65676B] hover:text-[#B24020]"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))
          )}
        </div>

        <form onSubmit={handleAddSkill} className="flex gap-2 pt-1">
          <input
            type="text"
            value={newSkill}
            onChange={(e) => setNewSkill(e.target.value)}
            placeholder="Add a skill (e.g. TypeScript, Docker)..."
            className="flex-1 max-w-xs px-3 py-1.5 text-xs rounded-full border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-full bg-[#0A66C2] text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add skill
          </button>
        </form>
      </div>

      {/* 30-Day Plan Checklist */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-5 space-y-3">
        <h2 className="text-sm font-semibold">30-day job-readiness plan</h2>
        <div className="space-y-2.5">
          {student.planItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => togglePlanItem(item.id)}
              className="w-full text-left flex items-center gap-2.5 text-xs"
            >
              {item.done ? (
                <CheckSquare className="w-4 h-4 text-[#057642] shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-[#65676B] shrink-0" />
              )}
              <span className="px-2 py-0.5 rounded bg-[#F4F2EE] dark:bg-[#252A30] text-[10px] font-semibold">
                {item.day}
              </span>
              <span className={item.done ? 'line-through text-[#65676B]' : ''}>
                {item.title}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Preferences */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-5 space-y-3">
        <h2 className="text-sm font-semibold">Portal preferences</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            className="px-4 py-2 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium"
          >
            Theme: {darkMode ? 'Dark mode' : 'Light mode'}
          </button>
          <button
            type="button"
            onClick={() => setPresenterMode(!presenterMode)}
            className="px-4 py-2 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium"
          >
            Presenter mode: {presenterMode ? 'On' : 'Off'}
          </button>
        </div>
      </div>
    </div>
  );
}
