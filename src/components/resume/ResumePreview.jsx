import React from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';

function normalizeUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

function cleanDisplayLink(url) {
  return String(url || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/$/, '');
}

/**
 * Overleaf / LaTeX-style single-column ATS resume sheet renderer.
 * Renders strictly from GeneratedResumeJSON + personal header (no tables, no icons, no columns).
 */
export default function ResumePreview({
  personal,
  resume,
  zoom,
  onZoomChange,
  isDraft = false,
}) {
  const links = [
    personal?.linkedin ? { label: cleanDisplayLink(personal.linkedin), url: normalizeUrl(personal.linkedin) } : null,
    personal?.github ? { label: cleanDisplayLink(personal.github), url: normalizeUrl(personal.github) } : null,
    personal?.portfolio ? { label: cleanDisplayLink(personal.portfolio), url: normalizeUrl(personal.portfolio) } : null,
  ].filter(Boolean);

  const contactItems = [personal?.city, personal?.phone, personal?.email].filter(Boolean);

  const sectionOrder = resume?.sectionOrder || [];
  const hasAnyContent =
    Boolean(personal?.name?.trim()) ||
    Boolean(personal?.email?.trim()) ||
    Boolean(personal?.phone?.trim()) ||
    sectionOrder.length > 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#40454E] h-full">
      {/* Top Preview Toolbar */}
      <div className="h-9 px-3.5 bg-[#2B2F36] text-white/90 flex items-center justify-between text-xs shrink-0 border-b border-black/20">
        <div className="flex items-center gap-2 truncate">
          <span className="font-medium">A4 ATS Document • Page 1 of 1</span>
          {isDraft && (
            <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] text-amber-200 font-medium">
              Live Draft — Click &quot;Generate ATS Resume&quot; to run audit
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(65, zoom - 10))}
            aria-label="Zoom out"
            className="p-1 rounded hover:bg-white/10"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-10 text-center font-medium">{zoom}%</span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(125, zoom + 10))}
            aria-label="Zoom in"
            className="p-1 rounded hover:bg-white/10"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable A4 Paper Canvas */}
      <div className="flex-1 overflow-auto p-4 sm:p-6 flex justify-center items-start">
        <div
          id="resume-a4-print-area"
          className="bg-white text-[#111111] w-full max-w-[794px] min-h-[1050px] p-8 sm:p-10 origin-top transition-transform border border-black/10 shadow-lg"
          style={{
            fontFamily: "'Georgia', 'Times New Roman', serif",
            transform: `scale(${zoom / 100})`,
            marginBottom: zoom > 100 ? `${(zoom - 100) * 8}px` : 0,
          }}
        >
          {!hasAnyContent ? (
            <div className="h-full min-h-[820px] flex flex-col items-center justify-center text-center px-6 text-[#666666]">
              <div className="text-sm font-semibold text-[#111111]">
                Your A4 ATS Resume Preview
              </div>
              <p className="text-xs mt-1.5 max-w-sm leading-relaxed">
                Enter your details in the intake form on the left. As you type, your resume updates live here, and AI will format and optimize it for ATS.
              </p>
            </div>
          ) : (
            <>
          {/* Header */}
          <header className="text-center border-b border-[#191919] pb-2.5 mb-3">
            <h1 className="text-[22px] font-bold tracking-tight text-[#111111]">
              {personal?.name?.trim() || ''}
            </h1>
            {contactItems.length > 0 && (
              <div className="text-[11px] text-[#333333] mt-1">
                {contactItems.join(' | ')}
              </div>
            )}
            {links.length > 0 && (
              <div className="text-[11px] mt-1 flex flex-wrap justify-center gap-x-2">
                {links.map((lk, idx) => (
                  <React.Fragment key={lk.url}>
                    {idx > 0 && <span className="text-[#666666]">|</span>}
                    <a
                      href={lk.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#0A66C2] underline decoration-[#0A66C2]/50 hover:decoration-[#0A66C2]"
                    >
                      {lk.label}
                    </a>
                  </React.Fragment>
                ))}
              </div>
            )}
          </header>

          {/* Sections in AI-specified standard order */}
          <div className="space-y-3">
            {sectionOrder.map((secName) => {
              if (secName === 'Summary' && resume?.summary) {
                return (
                  <section key="Summary">
                    <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-[#111111] border-b border-[#CCCCCC] pb-0.5 mb-1.5">
                      Summary
                    </h2>
                    <p className="text-[11.5px] leading-relaxed text-[#222222]">
                      {resume.summary}
                    </p>
                  </section>
                );
              }

              if (secName === 'Education' && resume?.education?.length > 0) {
                return (
                  <section key="Education">
                    <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-[#111111] border-b border-[#CCCCCC] pb-0.5 mb-1.5">
                      Education
                    </h2>
                    <div className="space-y-1.5">
                      {resume.education.map((ed, idx) => (
                        <div key={idx} className="space-y-0.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="text-[12px] font-bold text-[#111111]">
                              {ed.college}
                            </div>
                            <div className="text-[11px] text-[#333333] shrink-0">
                              {ed.year}
                            </div>
                          </div>
                          <div className="flex items-baseline justify-between gap-2 text-[11.5px] text-[#222222]">
                            <span className="italic">{ed.degree}</span>
                            {ed.cgpa && <span className="text-[11px] text-[#444444]">{ed.cgpa}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }

              if (secName === 'Skills' && resume?.skillsGrouped?.length > 0) {
                return (
                  <section key="Skills">
                    <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-[#111111] border-b border-[#CCCCCC] pb-0.5 mb-1.5">
                      Skills
                    </h2>
                    <div className="space-y-1">
                      {resume.skillsGrouped.map((group, idx) => (
                        <div key={idx} className="text-[11.5px] leading-snug text-[#222222]">
                          <span className="font-bold">{group.category}: </span>
                          <span>{(group.items || []).join(', ')}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }

              if (secName === 'Projects' && resume?.projects?.length > 0) {
                return (
                  <section key="Projects">
                    <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-[#111111] border-b border-[#CCCCCC] pb-0.5 mb-1.5">
                      Projects
                    </h2>
                    <div className="space-y-2">
                      {resume.projects.map((proj, idx) => (
                        <div key={idx} className="space-y-0.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="text-[12px] font-bold text-[#111111]">
                              {proj.title}
                              {proj.techStack && (
                                <span className="font-normal italic text-[#444444]">
                                  {' '}
                                  | {proj.techStack}
                                </span>
                              )}
                            </div>
                            {proj.link && (
                              <a
                                href={normalizeUrl(proj.link)}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-[#0A66C2] underline shrink-0"
                              >
                                Link
                              </a>
                            )}
                          </div>
                          {proj.bullets?.length > 0 && (
                            <ul className="list-disc pl-4 space-y-0.5">
                              {proj.bullets.map((b, bIdx) => (
                                <li
                                  key={bIdx}
                                  className="text-[11.5px] leading-snug text-[#222222]"
                                >
                                  {b}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }

              if (secName === 'Experience' && resume?.experience?.length > 0) {
                return (
                  <section key="Experience">
                    <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-[#111111] border-b border-[#CCCCCC] pb-0.5 mb-1.5">
                      Experience
                    </h2>
                    <div className="space-y-2">
                      {resume.experience.map((ex, idx) => (
                        <div key={idx} className="space-y-0.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="text-[12px] font-bold text-[#111111]">
                              {ex.role}
                              {ex.company && (
                                <span className="font-normal text-[#444444]">
                                  {' '}
                                  — {ex.company}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#333333] shrink-0">
                              {ex.duration}
                            </div>
                          </div>
                          {ex.bullets?.length > 0 && (
                            <ul className="list-disc pl-4 space-y-0.5">
                              {ex.bullets.map((b, bIdx) => (
                                <li
                                  key={bIdx}
                                  className="text-[11.5px] leading-snug text-[#222222]"
                                >
                                  {b}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }

              if (
                secName === 'Certifications' &&
                (resume?.certifications?.length > 0 ||
                  resume?.achievements?.length > 0 ||
                  resume?.extracurricular?.length > 0)
              ) {
                const combined = [
                  ...(resume.certifications || []),
                  ...(resume.achievements || []),
                  ...(resume.extracurricular || []),
                ];
                return (
                  <section key="Certifications">
                    <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-[#111111] border-b border-[#CCCCCC] pb-0.5 mb-1.5">
                      Certifications
                    </h2>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {combined.map((item, idx) => (
                        <li
                          key={idx}
                          className="text-[11.5px] leading-snug text-[#222222]"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              }

              return null;
            })}
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
