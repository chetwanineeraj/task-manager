import React from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { Moon, ArrowRight, CheckCircle2, ShieldAlert, X } from 'lucide-react';

export const RolloverResultModal: React.FC = () => {
  const { lastRolloverResult, clearRolloverResult } = usePlanner();

  if (!lastRolloverResult) return null;

  const { rolledTasks, closedMilestones, anchoredReminders } = lastRolloverResult;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-purple-200 dark:border-purple-800/80 w-full max-w-xl overflow-hidden font-sans">
        <div className="flex items-center justify-between px-6 py-4 border-b border-purple-100 dark:border-purple-900/60 bg-purple-50 dark:bg-purple-950/40">
          <div className="flex items-center space-x-2 text-purple-700 dark:text-purple-300">
            <Moon className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <div>
              <h2 className="text-base font-bold">End-of-Day Rollover Executed (00:00)</h2>
              <p className="text-xs text-purple-600/80 dark:text-purple-400/80">
                BRD Section 4.1 Incomplete Item Rollover Matrix Rules Applied
              </p>
            </div>
          </div>
          <button
            onClick={clearRolloverResult}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {/* Section 1: Rolled Tasks (Time > 0) */}
          <div className="border border-emerald-200 dark:border-emerald-800/50 rounded-lg p-3 bg-emerald-50/50 dark:bg-emerald-950/20">
            <div className="flex items-center space-x-2 font-semibold text-emerald-800 dark:text-emerald-300 mb-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>
                1. Rolled Forward to Next Eligible Day Type ({rolledTasks.length})
              </span>
            </div>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mb-2">
              Actionable tasks with duration &gt; 0 mins automatically advanced to their next matching day type (Workday / Holiday / Both) and synced to calendar.
            </p>
            {rolledTasks.length === 0 ? (
              <p className="italic text-slate-500">No eligible tasks required rollover.</p>
            ) : (
              <ul className="space-y-1.5">
                {rolledTasks.map(t => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded border border-emerald-200 dark:border-emerald-900/60"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{t.title}</span>
                    <span className="flex items-center space-x-1 text-slate-500 font-mono text-[11px]">
                      <span>{t.fromDate}</span>
                      <ArrowRight className="w-3 h-3 text-emerald-500" />
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">{t.toDate}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Section 2: Zero Duration Milestones (Time = 0) */}
          <div className="border border-blue-200 dark:border-blue-800/50 rounded-lg p-3 bg-blue-50/50 dark:bg-blue-950/20">
            <div className="flex items-center space-x-2 font-semibold text-blue-800 dark:text-blue-300 mb-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
              <span>
                2. Closed Zero-Duration Checkpoints ({closedMilestones.length})
              </span>
            </div>
            <p className="text-[11px] text-blue-700 dark:text-blue-400 mb-2">
              Tasks with Time = 0 mins closed as day-end milestones without rolling forward.
            </p>
            {closedMilestones.length === 0 ? (
              <p className="italic text-slate-500">None in active queue.</p>
            ) : (
              <ul className="space-y-1.5">
                {closedMilestones.map(m => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded border border-blue-200 dark:border-blue-900/60"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{m.title}</span>
                    <span className="text-blue-600 dark:text-blue-400 font-medium text-[11px] bg-blue-100 dark:bg-blue-900/40 px-2 py-0.5 rounded">
                      Closed Checkpoint
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Section 3: Standalone Reminders (Never roll over) */}
          <div className="border border-amber-200 dark:border-amber-800/50 rounded-lg p-3 bg-amber-50/50 dark:bg-amber-950/20">
            <div className="flex items-center space-x-2 font-semibold text-amber-800 dark:text-amber-300 mb-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <span>
                3. Anchored Standalone Reminders ({anchoredReminders.length})
              </span>
            </div>
            <p className="text-[11px] text-amber-700 dark:text-amber-400 mb-2">
              Standalone reminders remain permanently anchored to their scheduled date/time as missed/completed alerts.
            </p>
            {anchoredReminders.length === 0 ? (
              <p className="italic text-slate-500">None in active queue.</p>
            ) : (
              <ul className="space-y-1.5">
                {anchoredReminders.map(r => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded border border-amber-200 dark:border-amber-900/60"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{r.title}</span>
                    <span className="text-amber-700 dark:text-amber-400 font-medium text-[11px] bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 rounded">
                      Anchored (No Roll)
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end pt-3">
            <button
              onClick={clearRolloverResult}
              className="px-5 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg shadow"
            >
              Acknowledge & Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
