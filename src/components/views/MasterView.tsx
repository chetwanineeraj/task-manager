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
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
    nextInQueue,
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
    toggleDayEventComplete,
    addNote
  } = usePlanner();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [noteText, setNoteText] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [eventsModal, setEventsModal] = useState<EventsModalMode>(null);
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [inventoryGoalFilter, setInventoryGoalFilter] = useState<string>('all');
  const [nextQueuePreviewIdx, setNextQueuePreviewIdx] = useState<number>(0);

  const queuePreviewList = useMemo(
    () => [upNextTask, ...nextInQueue].filter((t): t is Task => Boolean(t)),
    [upNextTask, nextInQueue]
  );
  const safePreviewIdx = queuePreviewList.length > 0 ? nextQueuePreviewIdx % queuePreviewList.length : 0;
  const displayedNextTask = queuePreviewList[safePreviewIdx] || null;

  useEffect(() => {
    setNextQueuePreviewIdx(0);
  }, [currentTask?.id]);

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

  // 4. Task Inventory Summary (Goals Count + Tasks Count + Total Hours) & Grouped List
  const inventoryTotalMinutes = useMemo(
    () => inventoryTasks.reduce((sum, t) => sum + (t.estimatedDuration || 0), 0),
    [inventoryTasks]
  );
  const inventoryTotalHours = (inventoryTotalMinutes / 60).toFixed(1);

  const inventoryGroups = useMemo(() => {
    const map = new Map<string, { key: string; goalId?: string; label: string; items: Task[]; totalMinutes: number }>();
    for (const inv of inventoryTasks) {
      const key = inv.goalId || '__general__';
      let grp = map.get(key);
      if (!grp) {
        const g = inv.goalId ? goals.find(item => item.id === inv.goalId) : undefined;
        grp = {
          key,
          goalId: inv.goalId,
          label: g ? g.name.split('—')[0].trim() : 'General / Unassigned',
          items: [],
          totalMinutes: 0
        };
        map.set(key, grp);
      }
      grp.items.push(inv);
      grp.totalMinutes += inv.estimatedDuration || 0;
    }
    return Array.from(map.values());
  }, [inventoryTasks, goals]);

  const inventoryGoalCount = inventoryGroups.length;
  const visibleInventoryGroups =
    inventoryGoalFilter === 'all'
      ? inventoryGroups
      : inventoryGroups.filter(g => g.key === inventoryGoalFilter);

  // 5. Monthly Horizon: Top 3 GOALS clubbed from regular tasks (excluding Routines, Events, Shadows, Reminders)
  const topMonthlyGoals = useMemo(() => {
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

    const totals = new Map<string, { key: string; label: string; minutes: number; taskCount: number }>();

    for (let d = 1; d <= days; d++) {
      const dateStr = `${year}-${mm}-${String(d).padStart(2, '0')}`;
      const dayType = resolveDayType(dateStr, dayClassifications);
      for (const task of eligibleTasks) {
        if (isTaskSkippedOnDate(task, dateStr)) continue;
        if (!isTaskScheduledOnDate(task, dateStr, dayType)) continue;
        const mins = getTaskDurationOnDate(task, dateStr, dayType);
        if (mins <= 0) continue;
        const key = task.goalId || '__general__';
        const g = task.goalId ? goals.find(goal => goal.id === task.goalId) : undefined;
        const label = g ? g.name.split('—')[0].trim() : 'General / Unlinked';
        const existing = totals.get(key);
        if (existing) {
          existing.minutes += mins;
          existing.taskCount += 1;
        } else {
          totals.set(key, { key, label, minutes: mins, taskCount: 1 });
        }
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
        {/* 1. Active Task Card (no caption; timer on right of title; 4 small buttons on 1 line) */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-blue-500/70 shadow-md p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight break-words min-w-0">
              {currentTask ? currentTask.title : 'No active task'}
            </h2>
            {currentTask && (
              <span className="shrink-0 font-mono text-sm sm:text-base font-extrabold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-lg">
                {formatTimer(elapsedSeconds)}
              </span>
            )}
          </div>

          {currentTask && (
            <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto">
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
                className={`flex-1 min-w-[70px] flex items-center justify-center space-x-1 px-2 py-1.5 rounded-lg text-white text-[11px] font-bold whitespace-nowrap ${
                  isTimerRunning ? 'bg-amber-500 hover:bg-amber-600' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isTimerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{isTimerRunning ? 'Pause' : 'Start'}</span>
              </button>

              <button
                type="button"
                onClick={() => returnTaskToQueue(currentTask.id)}
                className="flex-1 min-w-[70px] flex items-center justify-center space-x-1 px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Queue</span>
              </button>

              <button
                type="button"
                disabled={Boolean(currentTask.isEmptyTimeTask)}
                onClick={() => returnTaskToInventory(currentTask.id)}
                className="flex-1 min-w-[76px] flex items-center justify-center space-x-1 px-2 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 disabled:opacity-40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold whitespace-nowrap"
              >
                <Archive className="w-3 h-3" />
                <span>Inventory</span>
              </button>

              <button
                type="button"
                onClick={() => onPromptCompleteTask(currentTask)}
                className="flex-1 min-w-[78px] flex items-center justify-center space-x-1 px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Complete</span>
              </button>
            </div>
          )}

          {/* 2. Clickable Prev (left) & Next (right) buttons just below Active Task */}
          <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              disabled={!previousTask}
              onClick={() => previousTask && promoteTaskToFocus(previousTask.id)}
              title={previousTask ? `Bring "${previousTask.title}" back to focus` : 'No previous task'}
              className="inline-flex items-center space-x-1 max-w-[48%] px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ChevronLeft className="w-3 h-3 shrink-0" />
              <span className="font-mono uppercase text-[10px] text-slate-500 shrink-0">Prev:</span>
              <span className="font-semibold truncate">
                {previousTask ? previousTask.title : 'None'}
              </span>
            </button>

            <div className="inline-flex items-center max-w-[52%] rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-800/70 overflow-hidden">
              <button
                type="button"
                disabled={queuePreviewList.length <= 1}
                onClick={() => setNextQueuePreviewIdx(prev => (prev + 1) % Math.max(1, queuePreviewList.length))}
                title={queuePreviewList.length > 1 ? 'Show next task in queue' : 'No more tasks in queue'}
                className="px-2 py-1 font-mono uppercase text-[10px] font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 border-r border-blue-200/80 dark:border-blue-800/70 shrink-0 transition-colors"
              >
                Next{queuePreviewList.length > 1 ? ` (${safePreviewIdx + 1}/${queuePreviewList.length})` : ''}:
              </button>
              <button
                type="button"
                disabled={!displayedNextTask}
                onClick={() => displayedNextTask && promoteTaskToFocus(displayedNextTask.id)}
                title={displayedNextTask ? `Bring "${displayedNextTask.title}" into focus` : 'No next task in queue'}
                className="inline-flex items-center space-x-1 px-2 py-1 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-40 min-w-0 transition-colors"
              >
                <span className="font-semibold truncate">
                  {displayedNextTask ? displayedNextTask.title : 'None'}
                </span>
                <ChevronRight className="w-3 h-3 shrink-0" />
              </button>
            </div>
          </div>
        </section>

        {/* 3. Events Ended / Due / Next on SAME line */}
        <section className="grid grid-cols-3 gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setEventsModal('past')}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-400 p-3 sm:p-4 text-center sm:text-left shadow-sm transition-colors"
          >
            <div className="text-[10px] sm:text-[11px] font-mono uppercase text-slate-500 truncate">Events Ended</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-slate-800 dark:text-white mt-0.5">
              {pastEvents.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setEventsModal('due')}
            className="bg-white dark:bg-slate-900 rounded-xl border border-amber-300 dark:border-amber-700 hover:border-amber-500 p-3 sm:p-4 text-center sm:text-left shadow-sm transition-colors"
          >
            <div className="text-[10px] sm:text-[11px] font-mono uppercase text-amber-600 dark:text-amber-400 truncate">Events Due</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-amber-700 dark:text-amber-300 mt-0.5">
              {dueEvents.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setEventsModal('next')}
            className="bg-white dark:bg-slate-900 rounded-xl border border-emerald-200 dark:border-emerald-800 hover:border-emerald-500 p-3 sm:p-4 text-center sm:text-left shadow-sm transition-colors"
          >
            <div className="text-[10px] sm:text-[11px] font-mono uppercase text-emerald-600 dark:text-emerald-400 truncate">Events Next</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-emerald-700 dark:text-emerald-300 mt-0.5">
              {nextEvents.length}
            </div>
          </button>
        </section>

        {/* 4. Task Inventory Card (Goals Count + Tasks Count + Total Hours) */}
        <section>
          <button
            type="button"
            onClick={() => {
              setInventoryGoalFilter('all');
              setShowInventoryModal(true);
            }}
            className="w-full bg-white dark:bg-slate-900 rounded-xl border border-indigo-200 dark:border-indigo-800 hover:border-indigo-500 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2 shadow-sm transition-colors text-left"
          >
            <div className="text-[11px] font-mono uppercase font-bold text-indigo-600 dark:text-indigo-400">
              Task Inventory
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs sm:text-sm font-extrabold text-slate-800 dark:text-white">
              <span>
                {inventoryGoalCount} <span className="text-[11px] font-medium text-slate-500">Goals</span>
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span>
                {inventoryTasks.length} <span className="text-[11px] font-medium text-slate-500">Tasks</span>
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="text-indigo-700 dark:text-indigo-300">{inventoryTotalHours}h</span>
            </div>
          </button>
        </section>

        {/* 5. Monthly Horizon (Top 3 GOALS clubbed from regular tasks) & 6. Notes Writing Pad */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">
              Monthly Horizon &bull; Top 3 Goals
            </h3>
            {topMonthlyGoals.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No qualifying regular goal tasks this month.</p>
            ) : (
              <div className="space-y-1.5">
                {topMonthlyGoals.map((g, idx) => (
                  <div
                    key={g.key}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      #{idx + 1} {g.label}
                    </span>
                    <span className="text-xs font-mono shrink-0 flex items-center gap-2">
                      <span className="text-slate-500 font-semibold">{g.taskCount}</span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {(g.minutes / 60).toFixed(1)}h
                      </span>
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

      {/* Events List Modal (with Complete tick checkbox) */}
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
                modalEvents.map(ev => {
                  const isDone = Boolean(ev.completedDates?.includes(todayStr));
                  return (
                    <div
                      key={ev.id}
                      onClick={() => toggleDayEventComplete(ev.id, todayStr)}
                      className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isDone
                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 hover:border-emerald-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            isDone
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                          }`}
                        >
                          {isDone && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={`font-semibold truncate ${
                            isDone ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {ev.title}
                        </span>
                      </div>
                      <span className="font-mono text-slate-500 shrink-0">
                        {formatTime12Hour(ev.time)} ({ev.duration}m)
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Task Inventory List Modal (Grouped by Goal with Selector on Top) */}
      {showInventoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold">
                Task Inventory ({inventoryGoalCount} Goals &bull; {inventoryTasks.length} Tasks &bull; {inventoryTotalHours}h)
              </span>
              <button onClick={() => setShowInventoryModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Goal Selector Bar */}
            {inventoryGroups.length > 0 && (
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setInventoryGoalFilter('all')}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                    inventoryGoalFilter === 'all'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  All Goals ({inventoryTasks.length})
                </button>
                {inventoryGroups.map(grp => (
                  <button
                    key={grp.key}
                    type="button"
                    onClick={() => setInventoryGoalFilter(grp.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                      inventoryGoalFilter === grp.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {grp.label} ({grp.items.length})
                  </button>
                ))}
              </div>
            )}

            <div className="p-4 space-y-4 max-h-96 overflow-y-auto text-xs">
              {visibleInventoryGroups.length === 0 ? (
                <p className="text-slate-400 italic">Inventory is empty.</p>
              ) : (
                visibleInventoryGroups.map(grp => (
                  <div key={grp.key} className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono font-bold uppercase text-indigo-700 dark:text-indigo-300 border-b border-indigo-100 dark:border-indigo-900/50 pb-1">
                      <span>{grp.label}</span>
                      <span>
                        {grp.items.length} tasks &bull; {(grp.totalMinutes / 60).toFixed(1)}h
                      </span>
                    </div>
                    {grp.items.map(t => (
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
                    ))}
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
