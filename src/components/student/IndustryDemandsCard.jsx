import React from 'react';
import { TrendingUp, Lock, Crown, Sparkles, ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function IndustryDemandsCard({
  demands = [],
  unlocked = false,
  onUpgrade,
}) {
  const navigate = useNavigate();

  return (
    <section className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-[#0A66C2]" />
            <span>New Industry Demands &amp; Regular Job Role Updates</span>
          </h2>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            Live hiring trends, skills recruiters screen for right now, and fresher salary bands
          </p>
        </div>

        {unlocked ? (
          <span className="px-2.5 py-1 rounded-full bg-[#057642]/12 text-[#057642] text-[11px] font-bold">
            Live Platform Access
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onUpgrade?.('new_demands', 'growth_300')}
            className="px-3 py-1.5 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5 text-amber-300" />
            <span>Unlock in ₹300/mo</span>
          </button>
        )}
      </div>

      {!unlocked ? (
        <div className="p-4 rounded-[10px] border border-dashed border-[#CBD5E1] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold flex items-center gap-1.5 text-[#191919] dark:text-[#E9ECEF]">
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>{demands.length || 4} trending role updates &amp; skill demands ready</span>
            </div>
            <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              Upgrade to Growth Plan (₹300/mo) or JobReady Pro (₹400/mo) for full platform access to new demands and regular job role updates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpgrade?.('new_demands', 'growth_300')}
            className="px-3.5 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold cursor-pointer"
          >
            Upgrade Plan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {demands.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-[10px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-[#191919] dark:text-[#E9ECEF]">
                  {item.role}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[10px] font-semibold">
                  {item.demandTag}
                </span>
              </div>
              <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] leading-relaxed">
                {item.trendSummary}
              </p>
              <div className="flex flex-wrap gap-1">
                {(item.mustHaveSkills || []).map((sk) => (
                  <span
                    key={sk}
                    className="px-2 py-0.5 rounded bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] text-[10px] font-medium"
                  >
                    {sk}
                  </span>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                <span className="font-semibold text-[#057642]">{item.avgFresherRange}</span>
                <button
                  type="button"
                  onClick={() => navigate('/jobs')}
                  className="text-[#0A66C2] dark:text-[#378FE9] font-semibold inline-flex items-center gap-0.5 hover:underline cursor-pointer"
                >
                  <span>Browse roles</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
