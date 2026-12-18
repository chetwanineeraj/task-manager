import React, { useEffect, useState } from 'react';
import { Task } from '../../types';
import { CheckCircle2, Clock, Repeat, X } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { getTaskLegsTotalMinutes, getTodayDateStr, isTaskRepeating } from '../../utils/dateUtils';

interface TaskCompleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
}

export const TaskCompleteModal: React.FC<TaskCompleteModalProps> = ({ isOpen, onClose, task }) => {
  const { completeTask, goals } = usePlanner();
  const [actualMinutes, setActualMinutes] = useState<number>(45);
  const [endTimestampMs, setEndTimestampMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (task) {
      const nowMs = Date.now();
      setEndTimestampMs(nowMs);
      const runningSec = task.timerStartedAt
        ? Math.max(0, Math.floor((nowMs - new Date(task.timerStartedAt).getTime()) / 1000))
        : 0;
      const totalTrackedSec = (task.accumulatedActiveSeconds || 0) + runningSec;
      const hasLegs = Boolean((task.timeLegs && task.timeLegs.length > 0) || task.activeLegStartedAt);
      if (totalTrackedSec > 0) {
        setActualMinutes(Math.max(1, Math.round(totalTrackedSec / 60)));
      } else if (hasLegs) {
        setActualMinutes(getTaskLegsTotalMinutes(task, nowMs));
      } else {
        setActualMinutes(task.estimatedDuration || task.reminder?.durationMinutes || 0);
      }
    }
  }, [task]);

  if (!isOpen || !task) return null;

  const runningSecNow = task.timerStartedAt
    ? Math.max(0, Math.floor((Date.now() - new Date(task.timerStartedAt).getTime()) / 1000))
    : 0;
  const totalTrackedSeconds = (task.accumulatedActiveSeconds || 0) + runningSecNow;
  const trackedHrs = Math.floor(totalTrackedSeconds / 3600);
  const trackedMins = Math.floor((totalTrackedSeconds % 3600) / 60);
  const trackedSecs = totalTrackedSeconds % 60;
  const formattedTracked =
    trackedHrs > 0
      ? `${trackedHrs}h ${String(trackedMins).padStart(2, '0')}m ${String(trackedSecs).padStart(2, '0')}s`
      : `${String(trackedMins).padStart(2, '0')}:${String(trackedSecs).padStart(2, '0')}`;

  const linkedGoal = goals.find(g => g.id === task.goalId);
  const repeating = isTaskRepeating(task);
  const todayStr = getTodayDateStr();
  const formatStamp = (isoOrMs?: string | number) => {
    if (!isoOrMs) return '--';
    const d = new Date(isoOrMs);
    if (Number.isNaN(d.getTime())) return String(isoOrMs);
    return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const legsTotal = getTaskLegsTotalMinutes(task, endTimestampMs);
  const hasLegs = Boolean((task.timeLegs && task.timeLegs.length > 0) || task.activeLegStartedAt);

  const handleConfirm = () => {
    completeTask(task.id, actualMinutes, todayStr);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-emerald-200 dark:border-emerald-800/80 w-full max-w-md overflow-hidden font-sans">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/70 dark:bg-emerald-950/40">
          <div className="flex items-center space-x-2 text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold">Complete Task & Log Effort</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs text-slate-700 dark:text-slate-300">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Task Title</span>
            <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{task.title}</p>
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              {linkedGoal && (
                <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300">
                  Goal: {linkedGoal.name}
                </span>
              )}
              {repeating && (
                <span className="inline-flex items-center space-x-1 text-[11px] font-medium px-2 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300">
                  <Repeat className="w-3 h-3" />
                  <span>Repeating ({todayStr} only)</span>
                </span>
              )}
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 pb-2">
              <span>
                Start: <strong className="text-slate-900 dark:text-white">{formatStamp(task.startedAt)}</strong>
              </span>
              <span>
                End: <strong className="text-emerald-700 dark:text-emerald-400">{formatStamp(endTimestampMs)}</strong>
              </span>
            </div>
            {hasLegs && (
              <div className="text-[11px] font-mono text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/30 px-2 py-1 rounded">
                Play/Pause Legs: {task.timeLegs?.length || 0} completed
                {task.activeLegStartedAt ? ' + 1 active' : ''} &bull; Total: <strong>{legsTotal}m</strong>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center">
                <Clock className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                Actual Time Spent (minutes)
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                Est: {task.estimatedDuration} mins
              </span>
            </div>
            <input
              type="number"
              min="0"
              value={actualMinutes}
              onChange={e => setActualMinutes(parseInt(e.target.value, 10) || 0)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {task.isEmptyTimeTask
                ? 'Empty Time will be logged and returned to the queue.'
                : totalTrackedSeconds > 0
                ? `Tracked via Play/Pause timer: ${formattedTracked} across ${(task.timerSessions?.length || 0) + (task.timerStartedAt ? 1 : 0)} session(s).`
                : hasLegs
                ? `Prefilled from Play/Pause legs (${legsTotal}m).`
                : "No Play/Pause timer recorded — prefilled with estimated duration. Rolls up into linked Goal's Effort & % Completion."}
            </p>
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow"
            >
              [✓ Complete & Roll Up]
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
