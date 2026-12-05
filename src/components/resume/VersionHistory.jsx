import React from 'react';
import { History, Clock, Trash2, ArrowUpRight } from 'lucide-react';

export default function VersionHistory({
  versions,
  activeVersionId,
  onSelectVersion,
  onDeleteVersion,
}) {
  if (!versions || versions.length === 0) {
    return (
      <div className="p-5 text-center space-y-2 border border-dashed border-[#E0DFDC] dark:border-[#2D3238] rounded-[10px]">
        <History className="w-7 h-7 text-[#65676B] mx-auto" />
        <div className="text-xs font-semibold">No saved versions yet</div>
        <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
          Every AI-generated resume is automatically saved here with its ATS score and date so you can reopen it anytime.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
        Click any saved version to reopen it in the live A4 preview and ATS score card.
      </div>
      {versions.map((v) => {
        const isActive = v.id === activeVersionId;
        const score = v.atsReport?.score ?? 0;
        const dateStr = new Date(v.createdAt).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });

        return (
          <div
            key={v.id}
            className={`p-3 rounded-[8px] border transition-colors flex items-center justify-between gap-2 ${
              isActive
                ? 'border-[#0A66C2] bg-[#0A66C2]/[0.05] dark:bg-[#378FE9]/[0.08]'
                : 'border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#65676B]'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectVersion(v)}
              className="flex-1 text-left min-w-0"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold truncate">
                  {v.targetRole || 'Untitled Role'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    score >= 80
                      ? 'bg-[#057642]/10 text-[#057642]'
                      : 'bg-[#F4F2EE] dark:bg-[#252A30] text-[#191919] dark:text-[#E9ECEF]'
                  }`}
                >
                  ATS {score}/100
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {dateStr}
                </span>
                {v.model && <span className="truncate">• {v.model}</span>}
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onSelectVersion(v)}
                aria-label="Open version"
                className="p-1.5 rounded hover:bg-[#F4F2EE] dark:hover:bg-[#252A30] text-[#0A66C2]"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteVersion(v.id)}
                aria-label="Delete version"
                className="p-1.5 rounded hover:bg-[#F4F2EE] dark:hover:bg-[#252A30] text-[#65676B] hover:text-[#B24020]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
