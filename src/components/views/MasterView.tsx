import React, { useEffect, useMemo, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayEvent, Task } from '../../types';
import {
  formatTime12Hour,
  getDaysInMonth,
  getTaskDurationOnDate,
  getTodayDateStr,
  isEventForDate,
  isTaskScheduledOnDate,
  isTaskSkippedOnDate,
  parseTimeToMinutes,
  resolveDayType
} from '../../utils/dateUtils';
import {
  Archive,
  Calendar,
  CheckCircle2,
  LayoutGrid,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  X
} from 'lucide-react';

interface MasterViewProps {
  onOpenAddTask: () => void;
  onOpenAddGoal: () => void;
  onOpenAddRoutine: () => void;
  onOpenAddEvent: () => void;
  onPromptCompleteTask: (task: Task) => void;
}

type EventsModalMode = null | 'past' | 'due' | 'next';

export const MasterView: React.FC<MasterViewProps> = ({
  onOpenAddTask,
  onOpenAddGoal,
  onOpenAddRoutine,
  onOpenAddEvent,
  onPromptCompleteTask
}) => {
  const {
    setActiveTab,
    currentTask,
    previousTask,
    upNextTask,
    tasks,
    goals,
    dayEvents,
    dayClassifications,
    inventoryTasks,
    returnTaskToQueue,
    returnTaskToInventory,
    startTaskTimer,
    pauseTaskTimer,
    startTaskLeg,
    pauseTaskLeg,
    pushInventoryTaskToQueue,
    promoteTaskToFocus,
    addNote
  } = usePlanner();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [noteText, setNoteText] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [eventsModal, setEventsModal] = useState<EventsModalMode>(null);
  const [showInventoryModal, setShowInventoryModal] = useState(false);

  // Tick every second when timer is running, else every 30s to keep event buckets fresh
  const isTimerRunning = Boolean(currentTask?.timerStartedAt || currentTask?.activeLegStartedAt);
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), isTimerRunning ? 1000 : 30000);
    return () => window.clearInterval(id);
  }, [isTimerRunning]);

  const nowDate = new Date(nowMs);
  const todayStr = getTodayDateStr(nowDate);
  const todayDayType = resolveDayType(todayStr, dayClassifications);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const runningDeltaSeconds = currentTask?.timerStartedAt
    ? Math.max(0, Math.floor((nowMs - new Date(currentTask.timerStartedAt).getTime()) / 1000))
    : 0;
  const elapsedSeconds = (currentTask?.accumulatedActiveSeconds || 0) + runningDeltaSeconds;

  const formatTimer = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // 3. Today's Events split by End < Now, Start <= Now <= End, Start > Now
  const { pastEvents, dueEvents, nextEvents } = useMemo(() => {
    const todayEvts = dayEvents.filter(
      e => !e.isPastSnapshot && isEventForDate(e, todayStr, todayDayType)
    );
    const past: DayEvent[] = [];
    const due: DayEvent[] = [];
    const next: DayEvent[] = [];

    for (const ev of todayEvts) {
      const startMin = parseTimeToMinutes(ev.time || '09:00');
      if (startMin >= 9999) {
        next.push(ev);
        continue;
      }
      const endMin = startMin + Math.max(1, ev.duration || 30);
      if (endMin < nowMinutes) past.push(ev);
      else if (nowMinutes >= startMin && nowMinutes <= endMin) due.push(ev);
      else next.push(ev);
    }

    const byTime = (a: DayEvent, b: DayEvent) =>
      parseTimeToMinutes(a.time || '00:00') - parseTimeToMinutes(b.time || '00:00');

    return {
      pastEvents: past.sort(byTime),
      dueEvents: due.sort(byTime),
      nextEvents: next.sort(byTime)
    };
  }, [dayEvents, todayStr, todayDayType, nowMinutes]);

  // 4. Task Inventory Summary (Count + Total Hours)
  const inventoryTotalMinutes = useMemo(
    () => inventoryTasks.reduce((sum, t) => sum + (t.estimatedDuration || 0), 0),
    [inventoryTasks]
  );
  const inventoryTotalHours = (inventoryTotalMinutes / 60).toFixed(1);

  // 5. Monthly Horizon: Top 3 REGULAR Tasks (excluding Routines, Events, Shadows, Reminders)
  const topMonthlyTasks = useMemo(() => {
    const year = nowDate.getFullYear();
    const monthZero = nowDate.getMonth();
    const days = getDaysInMonth(year, monthZero);
    const mm = String(monthZero + 1).padStart(2, '0');

    const eligibleTasks = tasks.filter(t => {
      if (t.isPastSnapshot || t.status === 'archived' || t.isEmptyTimeTask) return false;
      if (t.itemType === 'routine' || t.itemType === 'reminder') return false;
      if (t.reminder?.enabled) return false;
      const g = t.goalId ? goals.find(goal => goal.id === t.goalId) : undefined;
      if (t.isShadow || g?.isShadow) return false;
      return true;
    });

    const totals = new Map<string, { task: Task; minutes: number }>();

    for (let d = 1; d <= days; d++) {
      const dateStr = `${year}-${mm}-${String(d).padStart(2, '0')}`;
      const dayType = resolveDayType(dateStr, dayClassifications);
      for (const task of eligibleTasks) {
        if (isTaskSkippedOnDate(task, dateStr)) continue;
        if (!isTaskScheduledOnDate(task, dateStr, dayType)) continue;
        const mins = getTaskDurationOnDate(task, dateStr, dayType);
        if (mins <= 0) continue;
        const existing = totals.get(task.id);
        if (existing) existing.minutes += mins;
        else totals.set(task.id, { task, minutes: mins });
      }
    }

    return Array.from(totals.values())
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 3);
  }, [tasks, goals, dayClassifications, nowDate]);

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    const goal = currentTask?.goalId ? goals.find(g => g.id === currentTask.goalId) : undefined;
    addNote({
      content: noteText.trim(),
      noteType: currentTask ? 'task' : 'general',
      taskId: currentTask?.id,
      taskTitle: currentTask?.title,
      goalId: currentTask?.goalId,
      goalName: goal?.name,
      source: 'web'
    });
    setNoteText('');
    setNoteSaved(true);
    window.setTimeout(() => setNoteSaved(false), 1800);
  };

  const modalEvents =
    eventsModal === 'past' ? pastEvents : eventsModal === 'due' ? dueEvents : nextEvents;
  const modalTitle =
    eventsModal === 'past'
      ? `Events Ended (${pastEvents.length})`
      : eventsModal === 'due'
      ? `Events Due Now (${dueEvents.length})`
      : `Events Next (${nextEvents.length})`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans">
      {/* 7. Minimal Top Menu (ONLY Normal View + Task/Goal/Routine/Event) */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 sticky top-0 z-30 shadow-sm">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('exec')}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Normal View</span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenAddTask}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Task</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddGoal}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Goal</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddRoutine}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Routine</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddEvent}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Event</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Single-Page Master Grid */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 space-y-4">
        {/* 1. Active Task Card + 4 Buttons */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-blue-500/70 shadow-md p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Active Task
            </span>
            {currentTask && (
              <span className="text-sm font-mono font-bold text-slate-700 dark:text-slate-200">
                {formatTimer(elapsedSeconds)}
              </span>
            )}
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight break-words">
            {currentTask ? currentTask.title : 'No active task'}
          </h2>

          {currentTask && (
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => returnTaskToQueue(currentTask.id)}
                className="flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Queue</span>
              </button>

              <button
                type="button"
                disabled={Boolean(currentTask.isEmptyTimeTask)}
                onClick={() => returnTaskToInventory(currentTask.id)}
                className="flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 disabled:opacity-40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold"
              >
                <Archive className="w-4 h-4" />
                <span>Inventory</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isTimerRunning) {
                    pauseTaskTimer(currentTask.id);
                    pauseTaskLeg(currentTask.id);
                  } else {
                    startTaskTimer(currentTask.id);
                    startTaskLeg(currentTask.id);
                  }
                }}
                className={`flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl text-white text-xs font-bold ${
                  isTimerRunning ? 'bg-amber-500 hover:bg-amber-600' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isTimerRunning ? 'Pause' : 'Start'}</span>
              </button>

              <button
                type="button"
                onClick={() => onPromptCompleteTask(currentTask)}
                className="flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Complete</span>
              </button>
            </div>
          )}

          {/* 2. Previous Task Completed (left) & Next Task in Queue (right) */}
          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="truncate">
              <span className="font-mono uppercase mr-1">Prev:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {previousTask ? previousTask.title : 'None'}
              </span>
            </div>
            <div className="truncate text-right">
              <span className="font-mono uppercase mr-1">Next:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {upNextTask ? upNextTask.title : 'None'}
              </span>
            </div>
          </div>
        </section>

        {/* 3. Events (Counts Only - Click to View All) & 4. Task Inventory */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setEventsModal('past')}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-400 p-4 text-left shadow-sm transition-colors"
          >
            <div className="text-[11px] font-mono uppercase text-slate-500">Events Ended</div>
            <div className="text-2xl font-extrabold font-mono text-slate-800 dark:text-white mt-1">
              {pastEvents.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setEventsModal('due')}
            className="bg-white dark:bg-slate-900 rounded-xl border border-amber-300 dark:border-amber-700 hover:border-amber-500 p-4 text-left shadow-sm transition-colors"
          >
            <div className="text-[11px] font-mono uppercase text-amber-600 dark:text-amber-400">Events Due</div>
            <div className="text-2xl font-extrabold font-mono text-amber-700 dark:text-amber-300 mt-1">
              {dueEvents.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setEventsModal('next')}
            className="bg-white dark:bg-slate-900 rounded-xl border border-emerald-200 dark:border-emerald-800 hover:border-emerald-500 p-4 text-left shadow-sm transition-colors"
          >
            <div className="text-[11px] font-mono uppercase text-emerald-600 dark:text-emerald-400">Events Next</div>
            <div className="text-2xl font-extrabold font-mono text-emerald-700 dark:text-emerald-300 mt-1">
              {nextEvents.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowInventoryModal(true)}
            className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-200 dark:border-indigo-800 hover:border-indigo-500 p-4 text-left shadow-sm transition-colors"
          >
            <div className="text-[11px] font-mono uppercase text-indigo-600 dark:text-indigo-400">Task Inventory</div>
            <div className="text-2xl font-extrabold font-mono text-indigo-700 dark:text-indigo-300 mt-1">
              {inventoryTasks.length}{' '}
              <span className="text-sm font-semibold text-slate-500">/ {inventoryTotalHours}h</span>
            </div>
          </button>
        </section>

        {/* 5. Monthly Horizon (Top 3 Regular Tasks) & 6. Notes Writing Pad */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">
              Monthly Horizon &bull; Top 3 Tasks
            </h3>
            {topMonthlyTasks.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No qualifying regular tasks this month.</p>
            ) : (
              <div className="space-y-2">
                {topMonthlyTasks.map(({ task, minutes }, idx) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      #{idx + 1} {task.title}
                    </span>
                    <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0">
                      {(minutes / 60).toFixed(1)}h
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveNote}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col"
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Notes Writing Pad
              </h3>
              {noteSaved && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Saved!
                </span>
              )}
            </div>
            <textarea
              rows={4}
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder={
                currentTask
                  ? `Write a note for "${currentTask.title}"...`
                  : 'Write a quick note...'
              }
              className="flex-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="submit"
                disabled={!noteText.trim()}
                className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-xs font-bold"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Save Note</span>
              </button>
            </div>
          </form>
        </section>
      </main>

      {/* Events List Modal */}
      {eventsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold flex items-center space-x-2">
                <Calendar className="w-4 h-4 text-emerald-500" />
                <span>{modalTitle}</span>
              </span>
              <button onClick={() => setEventsModal(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 max-h-80 overflow-y-auto text-xs">
              {modalEvents.length === 0 ? (
                <p className="text-slate-400 italic">No events in this group.</p>
              ) : (
                modalEvents.map(ev => (
                  <div
                    key={ev.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {ev.title}
                    </span>
                    <span className="font-mono text-slate-500 shrink-0">
                      {formatTime12Hour(ev.time)} ({ev.duration}m)
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Task Inventory List Modal */}
      {showInventoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold">
                Task Inventory ({inventoryTasks.length} Tasks &bull; {inventoryTotalHours}h)
              </span>
              <button onClick={() => setShowInventoryModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 max-h-96 overflow-y-auto text-xs">
              {inventoryTasks.length === 0 ? (
                <p className="text-slate-400 italic">Inventory is empty.</p>
              ) : (
                inventoryTasks.map(t => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {t.title}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">{t.estimatedDuration}m</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          promoteTaskToFocus(t.id);
                          setShowInventoryModal(false);
                        }}
                        className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                      >
                        Focus
                      </button>
                      <button
                        type="button"
                        onClick={() => pushInventoryTaskToQueue(t.id)}
                        className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                      >
                        Queue
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
