import React from 'react';
import { RefreshCw } from 'lucide-react';

/**
 * Allows Overleaf-style direct editing of the AI-generated resume JSON
 * (summary, project bullets, experience bullets) with live preview sync.
 */
export default function GeneratedSourceEditor({
  resume,
  onChange,
  onRecalculateScore,
}) {
  if (!resume) return null;

  const updateProjectBullet = (pIdx, bIdx, val) => {
    const projects = resume.projects.map((p, i) => {
      if (i !== pIdx) return p;
      const bullets = [...p.bullets];
      bullets[bIdx] = val;
      return { ...p, bullets };
    });
    onChange({ ...resume, projects });
  };

  const updateExperienceBullet = (eIdx, bIdx, val) => {
    const experience = resume.experience.map((ex, i) => {
      if (i !== eIdx) return ex;
      const bullets = [...ex.bullets];
      bullets[bIdx] = val;
      return { ...ex, bullets };
    });
    onChange({ ...resume, experience });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
          Fine-tune generated text directly. Changes update the A4 preview immediately.
        </p>
        <button
          type="button"
          onClick={onRecalculateScore}
          className="px-2.5 py-1 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] font-semibold inline-flex items-center gap-1 hover:border-[#0A66C2] shrink-0"
        >
          <RefreshCw className="w-3 h-3" />
          Re-score ATS
        </button>
      </div>

      {/* Summary */}
      <div className="space-y-1">
        <label className="block text-xs font-semibold">Summary</label>
        <textarea
          rows={3}
          value={resume.summary}
          onChange={(e) => onChange({ ...resume, summary: e.target.value })}
          className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
        />
      </div>

      {/* Projects */}
      {resume.projects?.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-xs font-semibold">Project Bullets</div>
          {resume.projects.map((proj, pIdx) => (
            <div
              key={pIdx}
              className="p-3 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2"
            >
              <div className="text-xs font-semibold text-[#0A66C2]">{proj.title}</div>
              {proj.bullets.map((b, bIdx) => (
                <textarea
                  key={bIdx}
                  rows={2}
                  value={b}
                  onChange={(e) => updateProjectBullet(pIdx, bIdx, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Experience */}
      {resume.experience?.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-xs font-semibold">Experience Bullets</div>
          {resume.experience.map((ex, eIdx) => (
            <div
              key={eIdx}
              className="p-3 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2"
            >
              <div className="text-xs font-semibold text-[#0A66C2]">
                {ex.role} — {ex.company}
              </div>
              {ex.bullets.map((b, bIdx) => (
                <textarea
                  key={bIdx}
                  rows={2}
                  value={b}
                  onChange={(e) => updateExperienceBullet(eIdx, bIdx, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315]"
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
