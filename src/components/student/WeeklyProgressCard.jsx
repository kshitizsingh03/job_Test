import React, { useState } from 'react';
import {
  CheckSquare,
  Square,
  Flame,
  CalendarCheck,
  FileBarChart2,
  Loader2,
  ChevronDown,
  ChevronUp,
  Crown,
} from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

export default function WeeklyProgressCard({
  weeklyProgress,
  weeklyReportUnlocked = true,
  onUpdated,
  onUpgrade,
}) {
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [togglingId, setTogglingId] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState('');

  const goals = weeklyProgress?.goals || [];
  const progressPct = weeklyProgress?.progressPct ?? 0;
  const streakDays = weeklyProgress?.streakDays ?? 0;
  const reports = weeklyProgress?.reports || [];

  const weeks = [1, 2, 3, 4];
  const weekGoals = goals.filter((g) => g.weekNumber === selectedWeek);
  const weekLabel = weekGoals[0]?.weekLabel || `Week ${selectedWeek}`;

  const handleToggle = async (goal) => {
    setTogglingId(goal.id);
    setError('');
    try {
      await apiFetch('/api/student/weekly/toggle', {
        method: 'POST',
        body: JSON.stringify({ goalId: goal.id, completed: !goal.completed }),
      });
      await onUpdated?.();
    } catch (err) {
      setError(err?.message || 'Could not update task.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleGenerateReport = async () => {
    if (!weeklyReportUnlocked) {
      onUpgrade?.('weekly_report', 'growth_300');
      return;
    }
    setReportLoading(true);
    setError('');
    try {
      await apiFetch('/api/student/weekly/report', {
        method: 'POST',
        body: JSON.stringify({ weekNumber: selectedWeek }),
      });
      setShowHistory(true);
      await onUpdated?.();
    } catch (err) {
      if (err?.status === 403 || err?.data?.upgradeRequired) {
        onUpgrade?.('weekly_report', 'growth_300');
      } else {
        setError(err?.message || 'Could not generate weekly report.');
      }
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <section className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <CalendarCheck className="w-4 h-4 text-[#057642]" />
            <span>4-Week Action Plan &amp; Progress</span>
          </h2>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            {weeklyProgress?.completedTasks ?? 0} of {weeklyProgress?.totalTasks ?? 0} tasks ticked • calculated directly from your checklist
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-amber-500/12 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" />
            <span>{streakDays}d streak</span>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#057642]/12 text-[#057642] text-xs font-bold">
            {progressPct}% complete
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full rounded-full bg-[#F3F5F8] dark:bg-[#252A30] overflow-hidden">
        <div
          className="h-full rounded-full bg-[#057642] transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {error && (
        <div className="p-2.5 rounded-[8px] bg-[#B24020]/10 text-xs text-[#B24020]">{error}</div>
      )}

      {goals.length === 0 ? (
        <div className="p-4 rounded-[8px] border border-dashed border-[#E2E8F0] dark:border-[#2D3238] text-xs text-[#65676B] dark:text-[#9AA0A6] text-center">
          Your 4-week checklist appears here as soon as you generate or refresh your AI Gap Report.
        </div>
      ) : (
        <>
          {/* Week Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 bg-[#F3F5F8] dark:bg-[#252A30] p-1 rounded-[8px]">
              {weeks.map((wk) => {
                const countDone = goals.filter((g) => g.weekNumber === wk && g.completed).length;
                const countTotal = goals.filter((g) => g.weekNumber === wk).length;
                return (
                  <button
                    key={wk}
                    type="button"
                    onClick={() => setSelectedWeek(wk)}
                    className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold cursor-pointer ${
                      selectedWeek === wk
                        ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] shadow-xs'
                        : 'text-[#65676B] dark:text-[#9AA0A6]'
                    }`}
                  >
                    W{wk} ({countDone}/{countTotal})
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={reportLoading}
              onClick={handleGenerateReport}
              className="px-3 py-1.5 rounded-[8px] border border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#0A66C2]/5 cursor-pointer"
            >
              {reportLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : !weeklyReportUnlocked ? (
                <Crown className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <FileBarChart2 className="w-3.5 h-3.5" />
              )}
              <span>
                {weeklyReportUnlocked
                  ? `Generate Week ${selectedWeek} Report`
                  : `Unlock Weekly Report (₹300/mo)`}
              </span>
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
              {weekLabel}
            </div>
            {weekGoals.map((goal) => (
              <button
                key={goal.id}
                type="button"
                disabled={togglingId === goal.id}
                onClick={() => handleToggle(goal)}
                className={`w-full text-left p-3 rounded-[8px] border flex items-start gap-2.5 transition-colors cursor-pointer ${
                  goal.completed
                    ? 'border-[#057642]/30 bg-[#057642]/[0.04]'
                    : 'border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2]'
                }`}
              >
                {togglingId === goal.id ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#0A66C2] shrink-0 mt-0.5" />
                ) : goal.completed ? (
                  <CheckSquare className="w-4 h-4 text-[#057642] shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 text-[#65676B] shrink-0 mt-0.5" />
                )}
                <span
                  className={`text-xs leading-relaxed ${
                    goal.completed
                      ? 'line-through text-[#65676B] dark:text-[#9AA0A6]'
                      : 'text-[#191919] dark:text-[#E9ECEF]'
                  }`}
                >
                  {goal.taskTitle}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Weekly Reports History */}
      {reports.length > 0 && (
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#2D3238] space-y-2">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="w-full flex items-center justify-between text-xs font-bold text-[#191919] dark:text-[#E9ECEF] cursor-pointer"
          >
            <span>Weekly Reports History ({reports.length})</span>
            {showHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {/* Latest summary always visible */}
          <div className="p-3.5 rounded-[8px] bg-[#F8FAFC] dark:bg-[#16191D] border border-[#E2E8F0] dark:border-[#2D3238] space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#0A66C2]">
                Week {reports[0].weekNumber} Report ({reports[0].tasksDone}/{reports[0].tasksTotal} •{' '}
                {reports[0].progressPct}%)
              </span>
              <span className="text-[11px] text-[#65676B]">
                {new Date(reports[0].createdAt).toLocaleDateString()}
              </span>
            </div>
            <p className="text-[#191919] dark:text-[#E9ECEF] leading-relaxed">
              {reports[0].summaryText}
            </p>
            {reports[0].testIncluded && typeof reports[0].testScore === 'number' && (
              <div className="text-[11px] text-[#057642] font-medium">
                Test Insights: {reports[0].testScore}%
                {Array.isArray(reports[0].testWeakTopics) && reports[0].testWeakTopics.length > 0
                  ? ` • Focus weak topics: ${reports[0].testWeakTopics.join(', ')}`
                  : ''}
              </div>
            )}
            {(reports[0].focusNext || []).length > 0 && (
              <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                <strong>Focus next:</strong> {reports[0].focusNext.join(' | ')}
              </div>
            )}
          </div>

          {showHistory && reports.length > 1 && (
            <div className="space-y-2">
              {reports.slice(1).map((rep) => (
                <div
                  key={rep.id}
                  className="p-3 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>
                      Week {rep.weekNumber} ({rep.tasksDone}/{rep.tasksTotal} • {rep.progressPct}%)
                    </span>
                    <span className="text-[11px] text-[#65676B]">
                      {new Date(rep.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-[#65676B] dark:text-[#9AA0A6]">{rep.summaryText}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
