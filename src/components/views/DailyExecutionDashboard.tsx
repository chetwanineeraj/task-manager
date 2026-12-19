import React, { useState, useEffect } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { Task } from '../../types';
import {
  parseTimeToMinutes,
  formatTime12Hour,
  getTaskLegsTotalMinutes,
  isDateInEffectiveRange,
  isReminderForDate,
  isEventForDate,
  getTodayDateStr,
  isTaskCompletedOnDate,
  isTaskScheduledOnDate,
  isTaskSkippedOnDate,
  isRoutineScheduledOnDate,
  isRoutineCompletedOnDate,
  resolveDayType
} from '../../utils/dateUtils';
import {
  CheckCircle2,
  Clock,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Database,
  Target,
  Repeat,
  Calendar,
  Edit,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Bell,
  ChevronRight,
  Share2,
  Check,
  Archive,
  ArrowUpRight,
  StickyNote,
  Send
} from 'lucide-react';

interface DailyExecutionDashboardProps {
  onOpenMasterRepos: (tab: 'tasks' | 'goals' | 'routines' | 'events') => void;
  onOpenAddTask: () => void;
  onOpenAddGoal: () => void;
  onOpenAddRoutine: () => void;
  onOpenAddEvent: () => void;
  onPromptCompleteTask: (task: Task) => void;
  onEditTask: (task: Task) => void;
}

export const DailyExecutionDashboard: React.FC<DailyExecutionDashboardProps> = ({
  onOpenMasterRepos,
  onOpenAddTask,
  onOpenAddGoal,
  onOpenAddRoutine,
  onOpenAddEvent,
  onPromptCompleteTask,
  onEditTask
}) => {
  const {
    tasks,
    completedTasks,
    completedRoutinesToday,
    inventoryTasks,
    previousTask,
    currentTask,
    concurrentFocusTasks,
    upNextTask,
    nextInQueue,
    dayEvents,
    dayClassifications,
    currentDate,
    currentDayType,
    goals,
    routines,
    addTask,
    deleteTask,
    deleteTasks,
    setDayClassification,
    updateTask,
    completeTask,
    completeRoutine,
    moveTaskUp,
    moveTaskDown,
    sortQueueByTime,
    pushInventoryTaskToQueue,
    generateInventoryTasksForGoal,
    promoteTaskToFocus,
    returnTaskToQueue,
    returnTaskToInventory,
    startTaskTimer,
    pauseTaskTimer,
    resetTaskTimer,
    startTaskLeg,
    pauseTaskLeg,
    barkConfig,
    sendBarkNotification,
    addNote,
    notes,
    gapLogs,
    openGapStartTime
  } = usePlanner();

  // Mobile Tab State
  const [mobileTab, setMobileTab] = useState<'completed' | 'focus' | 'queue'>('focus');
  const [inventoryGoalFilter, setInventoryGoalFilter] = useState<string>('all');
  const [addingInvGoalId, setAddingInvGoalId] = useState<string | null>(null);
  const [newInvTitle, setNewInvTitle] = useState<string>('');
  const [newInvDuration, setNewInvDuration] = useState<string>('30');
  const [quickNoteText, setQuickNoteText] = useState<string>('');
  const [noteSavedToast, setNoteSavedToast] = useState<boolean>(false);

  // Persistent Play/Pause Stopwatch tick for active task
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const timerRunning = Boolean(currentTask?.timerStartedAt || currentTask?.activeLegStartedAt);

  useEffect(() => {
    const syncClock = () => setNowMs(Date.now());
    syncClock();
    if (!timerRunning) return;
    const interval = setInterval(syncClock, 1000);
    window.addEventListener('focus', syncClock);
    document.addEventListener('visibilitychange', syncClock);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, [timerRunning]);

  const activeStartIso = currentTask?.timerStartedAt || currentTask?.activeLegStartedAt;
  const runningDeltaSeconds = activeStartIso
    ? Math.max(0, Math.floor((nowMs - new Date(activeStartIso).getTime()) / 1000))
    : 0;
  const elapsedSeconds = (currentTask?.accumulatedActiveSeconds || 0) + runningDeltaSeconds;

  const formatTimer = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const formatLegClock = (iso?: string) => {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const currentGoal = goals.find(g => g.id === currentTask?.goalId);
  const previousGoal = goals.find(g => g.id === previousTask?.goalId);
  const upNextGoal = goals.find(g => g.id === upNextTask?.goalId);

  const liveTodayStr = getTodayDateStr();
  const liveTodayDayType = resolveDayType(liveTodayStr, dayClassifications);

  // Filter day events for today (including recurring events: daily, weekday, holiday, weekly, monthly, yearly)
  const todayEvents = dayEvents.filter(
    e =>
      !e.isPastSnapshot &&
      isDateInEffectiveRange(liveTodayStr, e.effectiveFrom, e.effectiveUntil) &&
      isEventForDate(e, liveTodayStr, liveTodayDayType)
  );

  const nowDate = new Date(nowMs);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const isEventInActiveWindow = (evt: { time?: string; duration?: number }) => {
    const startMin = parseTimeToMinutes(evt.time || '00:00');
    if (startMin >= 9999) return false;
    const endMin = startMin + Math.max(1, evt.duration || 30);
    return nowMinutes >= startMin && nowMinutes <= endMin;
  };

  const isTaskInActiveWindow = (task: Task) => {
    if (!task.sdt) return false;
    const startMin = parseTimeToMinutes(task.sdt);
    if (startMin >= 9999) return false;
    let endMin = startMin + Math.max(1, task.estimatedDuration || task.reminder?.durationMinutes || 30);
    if (task.edt) {
      const parsedEnd = parseTimeToMinutes(task.edt);
      if (parsedEnd < 9999 && parsedEnd > startMin) endMin = parsedEnd;
    }
    return nowMinutes >= startMin && nowMinutes <= endMin;
  };

  const autoPushedEvents = todayEvents.filter(e => {
    if (!e.autoPush) return false;
    const evtMins = parseTimeToMinutes(e.time || '00:00');
    return evtMins >= 9999 || evtMins <= nowMinutes;
  });

  const formatIsoStamp = (iso?: string) => {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const handleAddActiveTaskNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNoteText.trim() || !currentTask) return;
    addNote({
      content: quickNoteText.trim(),
      noteType: 'task',
      taskId: currentTask.id,
      taskTitle: currentTask.title,
      goalId: currentTask.goalId,
      goalName: currentGoal?.name,
      source: 'web'
    });
    setQuickNoteText('');
    setNoteSavedToast(true);
    window.setTimeout(() => setNoteSavedToast(false), 2000);
  };

  const activeTaskNotes = currentTask
    ? notes.filter(n => n.taskId === currentTask.id).slice(0, 3)
    : [];

  // Scheduled routines matching today's date, frequency, and day type (excluding routines completed today)
  const todayRoutines = routines.filter(
    r =>
      !r.isPastSnapshot &&
      isRoutineScheduledOnDate(r, liveTodayStr, liveTodayDayType) &&
      !isRoutineCompletedOnDate(r, liveTodayStr)
  );

  // Today's active reminders from tasks (sorted chronologically)
  const todayReminders = tasks.filter(t => {
    if (
      t.isPastSnapshot ||
      t.status === 'completed' ||
      t.status === 'skipped' ||
      t.status === 'archived' ||
      t.status === 'inventory'
    ) {
      return false;
    }
    if (isTaskCompletedOnDate(t, liveTodayStr) || isTaskSkippedOnDate(t, liveTodayStr)) return false;
    if (t.itemType === 'reminder') {
      if (t.repeat && t.repeat !== 'none') {
        return isTaskScheduledOnDate(t, liveTodayStr, liveTodayDayType);
      }
      if (t.reminder?.enabled) {
        return isReminderForDate(t.reminder, liveTodayStr, liveTodayDayType);
      }
      const taskDate = (t.sdt || '').split(' ')[0] || (t.sdt || '').split('T')[0];
      return !taskDate || taskDate === liveTodayStr;
    }
    return isReminderForDate(t.reminder, liveTodayStr, liveTodayDayType);
  }).sort((a, b) => parseTimeToMinutes(a.reminder?.time || '15:45') - parseTimeToMinutes(b.reminder?.time || '15:45'));

  // Unified schedule: Day Events & Routines merged and sorted chronologically
  const todayScheduleItems = [
    ...todayEvents.map(e => ({
      id: 'evt-' + e.id,
      entityId: e.id,
      kind: 'event' as const,
      title: e.title.replace(/^\d\d:\d\d\s*/, ''),
      rawTime: e.time,
      timeMinutes: parseTimeToMinutes(e.time),
      duration: e.duration,
      repeat: e.repeat
    })),
    ...todayRoutines.map(r => ({
      id: 'rout-' + r.id,
      entityId: r.id,
      kind: 'routine' as const,
      title: r.name,
      rawTime: r.time || '07:00',
      timeMinutes: parseTimeToMinutes(r.time || '07:00'),
      duration: r.defaultDuration,
      repeat: r.frequency
    }))
  ].sort((a, b) => a.timeMinutes - b.timeMinutes);

  return (
    <div className="flex-1 flex flex-col bg-slate-100/70 dark:bg-slate-950 font-sans lg:min-h-0 lg:overflow-hidden">
      {/* Mobile/Tablet Tab Switcher */}
      <div className="lg:hidden sticky top-0 z-20 flex border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3 py-2 space-x-1.5 shrink-0 shadow-sm">
        <button
          onClick={() => setMobileTab('completed')}
          className={`flex-1 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
            mobileTab === 'completed'
              ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          Completed ({completedTasks.length + completedRoutinesToday.length})
        </button>
        <button
          onClick={() => setMobileTab('focus')}
          className={`flex-1 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
            mobileTab === 'focus'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          Current Focus
        </button>
        <button
          onClick={() => setMobileTab('queue')}
          className={`flex-1 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
            mobileTab === 'queue'
              ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          Queue ({(currentTask ? 1 : 0) + (upNextTask ? 1 : 0) + nextInQueue.length})
        </button>
      </div>

      {/* Main 3-Column Workspace (Desktop) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 p-3 sm:p-4 max-w-7xl mx-auto w-full lg:min-h-0">
        {/* ========================================================= */}
        {/* FR-1.2 LEFT PANE: COMPLETED TASKS & ROUTINES (Col 1-3)    */}
        {/* ========================================================= */}
        <div
          className={`lg:col-span-3 flex flex-col gap-3 lg:min-h-0 ${
            mobileTab !== 'completed' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Completed Tasks Log (Shortened to accommodate Completed Routines below) */}
          <div className="lg:flex-[3] lg:min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/80">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 font-mono">
                  Completed Tasks Log
                </h2>
              </div>
              <span className="text-[11px] font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                {completedTasks.length}
              </span>
            </div>

            <div className="lg:flex-1 lg:overflow-y-auto p-3 space-y-2 font-mono text-xs">
              {completedTasks.length === 0 ? (
                <div className="text-center py-6 text-slate-400 font-sans text-xs">
                  No tasks completed yet today.
                </div>
              ) : (
                completedTasks.map((task, idx) => (
                  <div
                    key={task.id}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-2">
                        <span className="font-bold text-slate-500 dark:text-slate-400 min-w-[1.25rem]">
                          {idx + 1}.
                        </span>
                        <div>
                          <span className="font-sans font-semibold text-slate-800 dark:text-slate-200 block line-through opacity-85">
                            {task.title}
                          </span>
                          <div className="flex items-center space-x-2 text-[10px] text-slate-500 mt-0.5">
                            <span className="flex items-center">
                              <Clock className="w-3 h-3 mr-0.5 text-emerald-500" />
                              {task.loggedTimeMinutes || task.estimatedDuration}m logged
                            </span>
                            {task.completedAt && (
                              <span>&bull; {task.completedAt.split(' ')[1] || task.completedAt}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    </div>
                  </div>
                ))
              )}

              {completedTasks.length < 3 &&
                Array.from({ length: Math.max(0, 3 - completedTasks.length) }).map((_, i) => (
                  <div
                    key={'empty-' + i}
                    className="p-2 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-slate-300 dark:text-slate-700 text-center select-none"
                  >
                    <span className="font-mono text-xs">{completedTasks.length + i + 1}. ------------</span>
                  </div>
                ))}
            </div>
          </div>

          {/* Completed Routines Log (Directly below Completed Tasks Log) */}
          <div className="lg:flex-[2] lg:min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-purple-50/70 dark:bg-purple-950/20">
              <div className="flex items-center space-x-2">
                <Repeat className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 font-mono">
                  Completed Routines
                </h2>
              </div>
              <span className="text-[11px] font-mono font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 px-2 py-0.5 rounded-full">
                {completedRoutinesToday.length}
              </span>
            </div>

            <div className="lg:flex-1 lg:overflow-y-auto p-3 space-y-2 font-mono text-xs">
              {completedRoutinesToday.length === 0 ? (
                <div className="text-center py-6 text-slate-400 font-sans text-xs">
                  No routines completed yet today.
                </div>
              ) : (
                completedRoutinesToday.map((routine, idx) => {
                  const todayLog = routine.completionLogs?.find(log => log.date === liveTodayStr);
                  return (
                    <div
                      key={routine.id}
                      className="p-2 rounded-lg border border-purple-200/80 dark:border-purple-900/50 bg-purple-50/40 dark:bg-purple-950/20 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-2">
                          <span className="font-bold text-purple-500 dark:text-purple-400 min-w-[1.25rem]">
                            {idx + 1}.
                          </span>
                          <div>
                            <span className="font-sans font-semibold text-slate-800 dark:text-slate-200 block line-through opacity-85">
                              {routine.name}
                            </span>
                            <div className="flex items-center space-x-2 text-[10px] text-slate-500 mt-0.5">
                              <span className="flex items-center">
                                <Clock className="w-3 h-3 mr-0.5 text-purple-500" />
                                {todayLog?.loggedMinutes ?? routine.defaultDuration}m logged
                              </span>
                              {todayLog?.completedAt && (
                                <span>&bull; {todayLog.completedAt.split(' ')[1] || todayLog.completedAt}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <Check className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* FR-1.3 CENTER PANE: ACTIVE FOCUS STACK (Col 4-8)          */}
        {/* ========================================================= */}
        <div
          className={`lg:col-span-6 flex flex-col space-y-3.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1 pb-4 scroll-smooth ${
            mobileTab !== 'focus' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* 1. Previous Task Banner (FR-1.3) */}
          <div className="shrink-0 bg-slate-200/80 dark:bg-slate-800/90 rounded-lg px-3.5 sm:px-4 py-2 border border-slate-300 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-2 font-mono shadow-sm">
            <span className="text-slate-700 dark:text-slate-200 font-medium flex flex-wrap items-center gap-1">
              <span className="text-slate-500 dark:text-slate-400 mr-1 font-normal font-sans">⏮ Previous Task:</span>
              <strong className="text-slate-900 dark:text-white font-sans">
                {previousTask ? previousTask.title : 'None recorded yet'}
              </strong>
            </span>
            {previousGoal && (
              <span className="text-[10px] bg-slate-300/80 dark:bg-slate-700 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded font-sans">
                {previousGoal.name.split('—')[0].trim()}
              </span>
            )}
          </div>

          {/* 2. CURRENT TASK FOCUS CARD (FR-1.3 & Wireframe 1) */}
          <div className="shrink-0 min-h-fit bg-white dark:bg-slate-900 rounded-xl border-2 border-blue-500/80 dark:border-blue-500/60 shadow-md p-4 sm:p-5 flex flex-col relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500" />

            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 font-mono tracking-wider">
                  ★ CURRENT TASK FOCUS
                </span>
                {(currentTask?.isShadow || currentGoal?.isShadow) && (
                  <span className="inline-flex items-center text-[11px] font-bold text-violet-700 dark:text-violet-300 bg-violet-100 dark:bg-violet-950/60 px-2 py-0.5 rounded border border-violet-200 dark:border-violet-800 font-sans">
                    Shadow
                  </span>
                )}
                {currentTask?.reminder?.enabled && (
                  <span className="inline-flex items-center text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800 font-sans">
                    Urgent Reminder
                  </span>
                )}
                {currentTask?.pushToCalendar && (
                  <span className="inline-flex items-center text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 font-sans">
                    <Share2 className="w-3 h-3 mr-1" />
                    ⇄ 2-Way Sync
                  </span>
                )}
              </div>

              {currentGoal && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-mono">
                  [Goal: {currentGoal.name.split('—')[0].trim()}]
                </span>
              )}
            </div>

            {currentTask ? (
              <div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug break-words">
                  {currentTask.title}
                </h3>

                {/* Inline Action Controls */}
                <div className="flex items-center flex-wrap gap-2 my-4">
                  <button
                    onClick={() => onPromptCompleteTask(currentTask)}
                    className="flex items-center space-x-1.5 px-3.5 sm:px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-md hover:shadow-lg transition-all"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>[✓ Complete]</span>
                  </button>
                  <button
                    onClick={() => onEditTask(currentTask)}
                    className="flex items-center space-x-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 transition-colors"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>[Edit]</span>
                  </button>
                  <button
                    onClick={() => returnTaskToQueue(currentTask.id)}
                    className="flex items-center space-x-1 px-3 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 rounded-lg text-xs font-semibold border border-amber-200 dark:border-amber-900/50 transition-colors"
                    title="Push current task back to the queue"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>[↩ Queue]</span>
                  </button>
                  {!currentTask.isEmptyTimeTask && (
                    <>
                      <button
                        onClick={() => returnTaskToInventory(currentTask.id)}
                        className="flex items-center space-x-1 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-900/50 transition-colors"
                        title="Move task back to Task Inventory"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>[📦 Inventory]</span>
                      </button>
                      <button
                        onClick={() => deleteTask(currentTask.id)}
                        className="flex items-center space-x-1 px-3 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-semibold border border-rose-200 dark:border-rose-900/50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>[Delete]</span>
                      </button>
                    </>
                  )}

                  {/* Persistent Play/Pause Stopwatch (syncs timer + timeLegs) */}
                  <div className="sm:ml-auto flex items-center space-x-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                    <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                      {formatTimer(elapsedSeconds)}
                    </span>
                    <button
                      onClick={() => {
                        if (timerRunning) {
                          pauseTaskTimer(currentTask.id);
                          pauseTaskLeg(currentTask.id);
                        } else {
                          startTaskTimer(currentTask.id);
                          startTaskLeg(currentTask.id);
                        }
                      }}
                      className={`p-1 rounded text-white ${
                        timerRunning ? 'bg-amber-500 hover:bg-amber-600' : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                      title={timerRunning ? 'Pause & accumulate time' : 'Press Play to start/resume task timer'}
                    >
                      {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    </button>
                    {elapsedSeconds > 0 && (
                      <button
                        onClick={() => resetTaskTimer(currentTask.id)}
                        className="p-1 rounded text-slate-500 dark:text-slate-300 hover:text-slate-700 dark:hover:text-white"
                        title="Reset accumulated timer"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                    {barkConfig.enabled && barkConfig.deviceKey && (
                      <button
                        onClick={() =>
                          sendBarkNotification(
                            `Task Focus: ${currentTask.title}`,
                            `Est: ${currentTask.estimatedDuration}m · Tracked: ${formatTimer(elapsedSeconds)}`,
                            'timeSensitive'
                          )
                        }
                        className="px-1.5 py-0.5 rounded bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold"
                        title="Send instant Bark push alert to iPhone"
                      >
                        📲 Bark
                      </button>
                    )}
                  </div>
                </div>

                {/* Task Metadata (Restored directly on Active Focus Card) */}
                <div className="mt-4 font-mono text-xs space-y-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-lg text-slate-800 dark:text-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
                    <span className="text-slate-700 dark:text-slate-200 flex items-center">
                      <Bell className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 mr-1.5 shrink-0" />
                      Reminder:{' '}
                      <strong className="ml-1 text-slate-900 dark:text-white">
                        {currentTask.reminder?.enabled
                          ? `${currentTask.reminder.time} (${currentTask.reminder.durationMinutes}m)`
                          : 'None'}
                      </strong>
                    </span>
                    <span className="text-slate-700 dark:text-slate-200 flex items-center">
                      <ChevronRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 mr-1 shrink-0" />
                      Up Next:{' '}
                      <strong className="ml-1 text-emerald-700 dark:text-emerald-400 font-bold font-sans">
                        {upNextTask ? upNextTask.title : 'None in queue'}
                      </strong>
                    </span>
                  </div>

                  <div className="text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Date: <strong className="text-slate-900 dark:text-white">{currentTask.sdt ? currentTask.sdt.split(' ')[0] : currentDate}</strong>
                    </span>
                    <span>
                      Scheduled:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {formatTime12Hour(currentTask.sdt)} ({currentTask.estimatedDuration} mins)
                      </strong>
                    </span>
                    <span className="capitalize">
                      Day Tag: <strong className="text-slate-900 dark:text-white">{currentTask.dayTypeTag}</strong>
                    </span>
                  </div>

                  <div className="pt-1 text-slate-800 dark:text-slate-200 font-sans text-xs">
                    <span className="font-mono text-slate-600 dark:text-slate-400 mr-1">Desc:</span>
                    {currentTask.description || 'No detailed instructions provided.'}
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <span>
                      Pushed: <strong className="text-slate-900 dark:text-white">{formatIsoStamp(currentTask.pushedToActiveAt)}</strong>
                    </span>
                    <span>
                      Play Started: <strong className="text-slate-900 dark:text-white">{currentTask.startedAt ? formatIsoStamp(currentTask.startedAt) : 'Press ▶ Play'}</strong>
                    </span>
                    <span>
                      Sessions: <strong className="text-slate-900 dark:text-white">{(currentTask.timerSessions?.length || 0) + (timerRunning ? 1 : 0)}</strong>
                    </span>
                    {currentTask.completedAt && (
                      <span>
                        Completed: <strong className="text-emerald-700 dark:text-emerald-400">{currentTask.completedAt}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Inline Active Task Notes Capture (Restored directly on Active Focus Card) */}
                <form onSubmit={handleAddActiveTaskNote} className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center space-x-1">
                      <StickyNote className="w-3.5 h-3.5 text-amber-500" />
                      <span>Quick Note (auto-tags Goal &amp; Task)</span>
                    </span>
                    {noteSavedToast && (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Saved to Notes!
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quickNoteText}
                      onChange={e => setQuickNoteText(e.target.value)}
                      placeholder={`Add note for "${currentTask.title}"...`}
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!quickNoteText.trim()}
                      className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-xs font-semibold shrink-0"
                    >
                      <Send className="w-3 h-3" />
                      <span>Add Note</span>
                    </button>
                  </div>
                  {activeTaskNotes.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {activeTaskNotes.map(n => (
                        <div
                          key={n.id}
                          className="text-[11px] px-2.5 py-1 rounded bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{n.content}</span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </form>
              </div>
            ) : (
              <div className="text-center py-8 text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2 opacity-80" />
                <p className="font-bold text-slate-800 dark:text-slate-200">All tasks completed!</p>
                <p className="text-xs text-slate-500 mt-1">Add a new task or promote from queue.</p>
                {openGapStartTime && (
                  <p className="text-[11px] font-mono text-amber-600 dark:text-amber-400 mt-2">
                    ⏱ Audit Gap active since {new Date(openGapStartTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({gapLogs.length} logged)
                  </p>
                )}
                <button
                  onClick={onOpenAddTask}
                  className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold"
                >
                  + Add New Task
                </button>
              </div>
            )}

            {/* Simultaneous Concurrent Focus Tasks & Auto-Pushed Events */}
            {(concurrentFocusTasks.length > 0 || autoPushedEvents.length > 0) && (
              <div className="mt-4 pt-3 border-t border-violet-200 dark:border-violet-800/70 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300 font-mono">
                    ⚡ Simultaneous Focus ({concurrentFocusTasks.length + autoPushedEvents.length})
                  </span>
                </div>
                {autoPushedEvents.map(evt => (
                  <div
                    key={'focus-evt-' + evt.id}
                    className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-emerald-200 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                          📅 Auto-Push Event
                        </span>
                        {evt.isShadow && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-violet-200 text-violet-800 dark:bg-violet-900 dark:text-violet-200">
                            Shadow
                          </span>
                        )}
                        <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {evt.title}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                        {formatTime12Hour(evt.time)} ({evt.duration}m)
                      </span>
                    </div>
                  </div>
                ))}
                {concurrentFocusTasks.map(ct => {
                  const ctGoal = goals.find(g => g.id === ct.goalId);
                  const ctIsShadow = Boolean(ct.isShadow || ctGoal?.isShadow);
                  return (
                    <div
                      key={ct.id}
                      className="p-3 rounded-lg border border-violet-300 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/30 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold uppercase rounded ${
                              ctIsShadow
                                ? 'bg-violet-200 text-violet-800 dark:bg-violet-900 dark:text-violet-200'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                            }`}
                          >
                            {ctIsShadow ? 'Shadow' : 'Regular'}
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                            {ct.title}
                          </span>
                        </div>
                        {ctGoal && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {ctGoal.name.split('—')[0].trim()}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        <span>
                          {formatTime12Hour(ct.sdt)} ({ct.estimatedDuration}m) &bull; Started: {formatIsoStamp(ct.startedAt)} &bull; Logged: {getTaskLegsTotalMinutes(ct, nowMs)}m
                        </span>
                        <div className="flex items-center gap-1.5 font-sans">
                          <button
                            onClick={() => onPromptCompleteTask(ct)}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                          >
                            ✓ Complete
                          </button>
                          <button
                            onClick={() => onEditTask(ct)}
                            className="px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => returnTaskToQueue(ct.id)}
                            className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                            title="Return to queue"
                          >
                            ↩ Queue
                          </button>
                          <button
                            onClick={() => returnTaskToInventory(ct.id)}
                            className="px-2 py-1 rounded bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold"
                            title="Move back to Task Inventory"
                          >
                            📦 Inv
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Next Task Preview Card (Directly Below Current Focus Window) */}
          <div className="shrink-0 bg-slate-100/90 dark:bg-slate-800 rounded-lg p-3.5 border border-slate-200 dark:border-slate-700 text-xs font-mono flex flex-wrap items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center space-x-2">
              <span className="text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 rounded font-sans flex items-center">
                <ChevronRight className="w-3 h-3 mr-0.5 text-emerald-600" />
                Next Task:
              </span>
              <strong className="text-slate-800 dark:text-slate-100 font-sans">
                {upNextTask ? upNextTask.title : 'None in queue'}
              </strong>
              {upNextTask && (
                <span className="text-slate-400">({upNextTask.estimatedDuration} mins)</span>
              )}
              {upNextGoal && (
                <span className="text-[10px] bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 px-1.5 py-0.2 rounded font-sans">
                  {upNextGoal.name.split('—')[0].trim()}
                </span>
              )}
            </div>
            {upNextTask && (
              <button
                onClick={() => promoteTaskToFocus(upNextTask.id)}
                className="text-[11px] font-sans font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center space-x-1"
                title="Promote to active focus (runs simultaneously if one task is Shadow)"
              >
                <span>[Promote to Focus]</span>
              </button>
            )}
          </div>

          {/* 4. Master Repository Shortcuts (FR-1.3): 4 Quick-Launch Cards */}
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            <button
              onClick={() => onOpenMasterRepos('tasks')}
              className="flex items-center justify-center space-x-2 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 shadow-sm transition-all group"
            >
              <Database className="w-4 h-4 text-blue-600 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 font-sans">Task Master</span>
            </button>
            <button
              onClick={() => onOpenMasterRepos('goals')}
              className="flex items-center justify-center space-x-2 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 shadow-sm transition-all group"
            >
              <Target className="w-4 h-4 text-indigo-600 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 font-sans">Goal Master</span>
            </button>
            <button
              onClick={() => onOpenMasterRepos('routines')}
              className="flex items-center justify-center space-x-2 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-purple-400 dark:hover:border-purple-600 shadow-sm transition-all group"
            >
              <Repeat className="w-4 h-4 text-purple-600 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 font-sans">Routine Master</span>
            </button>
            <button
              onClick={() => onOpenMasterRepos('events')}
              className="flex items-center justify-center space-x-2 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 shadow-sm transition-all group"
            >
              <Calendar className="w-4 h-4 text-emerald-600 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 font-sans">Event Master</span>
            </button>
          </div>

          {/* 5. TODAY'S ACTIVE REMINDERS & DAY EVENTS PANEL */}
          <div className="shrink-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 font-mono text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center space-x-2">
                <Bell className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                  Today's Active Reminders & Day Events
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-sans">
                <button
                  onClick={onOpenAddTask}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  + Add Reminder
                </button>
                <span className="text-slate-300">|</span>
                <button
                  onClick={onOpenAddEvent}
                  className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700"
                >
                  + Add Event
                </button>
                <span className="text-slate-300">|</span>
                <button
                  onClick={() => onOpenMasterRepos('events')}
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-600"
                >
                  Manage Events
                </button>
              </div>
            </div>

            {/* Side-by-side: Reminders & Events */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-sans">
              {/* Active Reminders */}
              <div className="bg-amber-50/50 dark:bg-amber-950/20 p-2.5 rounded-lg border border-amber-200/80 dark:border-amber-900/40">
                <span className="text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300 font-mono block mb-1.5 flex items-center">
                  <Bell className="w-3 h-3 mr-1 text-amber-600" />
                  Active Reminders ({todayReminders.length}) &bull; Chronological
                </span>
                <div className="space-y-1.5 lg:max-h-36 lg:overflow-y-auto">
                  {todayReminders.map(t => (
                    <div
                      key={'rem-' + t.id}
                      className="flex items-center justify-between text-xs bg-white dark:bg-slate-800/80 p-1.5 rounded border border-amber-200 dark:border-amber-900/60"
                    >
                      <div className="truncate mr-2">
                        <span className="font-bold font-mono text-amber-700 dark:text-amber-400 mr-1.5">
                          {formatTime12Hour(t.reminder?.time || '15:45')}
                        </span>
                        <span className="text-slate-800 dark:text-slate-200 font-medium">
                          {t.title}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        ({t.reminder?.durationMinutes || 15}m)
                      </span>
                    </div>
                  ))}
                  {todayReminders.length === 0 && (
                    <p className="text-[11px] text-slate-400 italic">No reminders scheduled for today.</p>
                  )}
                </div>
              </div>

              {/* Day Events & Routines (Chronologically Sorted by AM/PM) */}
              <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5 rounded-lg border border-emerald-200/80 dark:border-emerald-900/40">
                <span className="text-[11px] font-bold uppercase text-emerald-800 dark:text-emerald-300 font-mono block mb-1.5 flex items-center">
                  <Calendar className="w-3 h-3 mr-1 text-emerald-600" />
                  Day Events & Routines ({todayScheduleItems.length}) &bull; Chronological
                </span>
                <div className="space-y-1.5 lg:max-h-36 lg:overflow-y-auto">
                  {todayScheduleItems.map(item => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between text-xs bg-white dark:bg-slate-800/80 p-1.5 rounded border ${
                        item.kind === 'event'
                          ? 'border-emerald-200 dark:border-emerald-900/60'
                          : 'border-purple-200 dark:border-purple-900/60'
                      }`}
                    >
                      <div className="truncate mr-2 flex items-center">
                        {item.kind === 'routine' ? (
                          <Repeat className="w-3 h-3 mr-1 text-purple-600 shrink-0" />
                        ) : (
                          <Calendar className="w-3 h-3 mr-1 text-emerald-600 shrink-0" />
                        )}
                        <span
                          className={`font-bold font-mono mr-1.5 ${
                            item.kind === 'event'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-purple-700 dark:text-purple-400'
                          }`}
                        >
                          {formatTime12Hour(item.rawTime)}
                        </span>
                        <span className="text-slate-800 dark:text-slate-200 font-medium">
                          {item.title}
                        </span>
                        {item.repeat && item.repeat !== 'none' && (
                          <span className="ml-1 text-[9px] font-mono text-purple-600 bg-purple-100 dark:bg-purple-950 dark:text-purple-300 px-1 py-0.2 rounded capitalize">
                            {item.repeat}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <span className="text-[10px] font-mono text-slate-400">
                          ({item.duration}m)
                        </span>
                        {item.kind === 'routine' && (
                          <button
                            onClick={() => completeRoutine(item.entityId, liveTodayStr)}
                            title="Mark routine done for today"
                            className="p-1 rounded bg-purple-100 hover:bg-emerald-600 text-purple-700 hover:text-white dark:bg-purple-900/50 dark:text-purple-300 dark:hover:bg-emerald-600 dark:hover:text-white transition-colors"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {todayScheduleItems.length === 0 && (
                    <p className="text-[11px] text-slate-400 italic">No events or routines scheduled today.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* FR-1.4 RIGHT PANE: NEXT IN QUEUE & TASK INVENTORY        */}
        {/* ========================================================= */}
        <div
          className={`lg:col-span-3 flex flex-col gap-3 lg:min-h-0 ${
            mobileTab !== 'queue' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Top: Next in Queue (Shortened to accommodate Task Inventory below) */}
          <div className="lg:flex-[3] lg:min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-800/80">
              <div className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 font-mono">
                  Next in Queue
                </h2>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={sortQueueByTime}
                  title="Sort entire queue chronologically by scheduled time"
                  className="flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-sans font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800 transition-colors"
                >
                  <Clock className="w-3 h-3 text-blue-600" />
                  <span>Sort by Time</span>
                </button>
                <span className="text-[11px] font-mono font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 px-2 py-0.5 rounded-full">
                  {(currentTask ? 1 : 0) + (upNextTask ? 1 : 0) + nextInQueue.length}
                </span>
              </div>
            </div>

            <div className="lg:flex-1 lg:overflow-y-auto p-3 space-y-2 font-mono text-xs">
            {/* 1. CURRENT FOCUS CARD AT TOP OF QUEUE */}
            {currentTask && (
              <div className={`p-2.5 rounded-lg border-2 shadow-sm ${
                currentTask.isEmptyTimeTask
                  ? 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60'
                  : 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start space-x-2 min-w-0 flex-1">
                    <span className="font-bold text-blue-700 dark:text-blue-300 shrink-0">#1</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-sans font-bold text-slate-900 dark:text-white break-words">
                          {currentTask.title}
                        </span>
                        <span className="text-[9px] font-mono bg-blue-200 text-blue-900 dark:bg-blue-900 dark:text-blue-200 px-1.5 py-0.2 rounded uppercase font-bold">
                          {currentTask.isEmptyTimeTask ? 'Empty Fallback' : 'Current Focus'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 mt-1 font-sans">
                        <span className="font-semibold text-blue-600 dark:text-blue-400 font-mono">{formatTime12Hour(currentTask.sdt)}</span>
                        <span>&bull; {currentTask.estimatedDuration}m</span>
                        <span>&bull; {getTaskLegsTotalMinutes(currentTask, nowMs)}m logged</span>
                        {currentTask.pushToCalendar && <span>&bull; ⇄ Sync</span>}
                      </div>
                    </div>
                  </div>
                  {/* Move Down button on Current Task */}
                  {!currentTask.isEmptyTimeTask && (
                    <div className="flex items-center space-x-0.5 shrink-0">
                      <button
                        onClick={() => moveTaskDown(currentTask.id)}
                        title="Move Down in Queue (Switch Active Focus)"
                        className="p-1.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-500 hover:text-white transition-colors"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 2. Up Next Item highlighted */}
            {upNextTask && (
              <div className={`p-2.5 rounded-lg border-2 ${
                upNextTask.isEmptyTimeTask
                  ? 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40'
                  : 'border-emerald-400/80 dark:border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/30'
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start space-x-2 min-w-0 flex-1">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 shrink-0">#2</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-sans font-bold text-slate-900 dark:text-white break-words">
                          {upNextTask.title}
                        </span>
                        <span className="text-[9px] font-mono bg-emerald-200 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200 px-1.5 py-0.2 rounded uppercase font-bold">
                          {upNextTask.isEmptyTimeTask ? 'Always-On Fallback' : 'Up Next'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 mt-1 font-sans">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono">{formatTime12Hour(upNextTask.sdt)}</span>
                        <span>&bull; {upNextTask.estimatedDuration}m</span>
                        {getTaskLegsTotalMinutes(upNextTask, nowMs) > 0 && (
                          <span className="text-blue-600 dark:text-blue-400 font-semibold">&bull; {getTaskLegsTotalMinutes(upNextTask, nowMs)}m logged</span>
                        )}
                        {upNextTask.pushToCalendar && <span>&bull; ⇄ Sync</span>}
                      </div>
                    </div>
                  </div>
                  {/* Move Up & Down Buttons for Up Next */}
                  <div className="flex items-center space-x-0.5 shrink-0">
                    {!upNextTask.isEmptyTimeTask && (
                      <>
                        <button
                          onClick={() => moveTaskUp(upNextTask.id)}
                          title="Move Up (Promote to Current Focus)"
                          className="p-1.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-500 hover:text-white transition-colors"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveTaskDown(upNextTask.id)}
                          title="Move Down in Queue"
                          className="p-1.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-500 hover:text-white transition-colors"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => promoteTaskToFocus(upNextTask.id)}
                      title="Promote directly to focus"
                      className="p-1.5 rounded bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 ml-0.5"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Today's Uncompleted Routines chronologically inside Execution Queue */}
            {[...todayRoutines]
              .sort((a, b) => parseTimeToMinutes(a.time || '07:00') - parseTimeToMinutes(b.time || '07:00'))
              .map(rout => {
                const startMin = parseTimeToMinutes(rout.time || '07:00');
                const endMin = startMin + Math.max(1, rout.defaultDuration || 15);
                const activeNow = startMin < 9999 && nowMinutes >= startMin && nowMinutes <= endMin;
                return (
                  <div
                    key={'exec-rout-' + rout.id}
                    className={`p-2.5 rounded-lg border transition-colors ${
                      activeNow
                        ? 'border-amber-500 ring-2 ring-amber-400/70 bg-amber-50 dark:bg-amber-950/40'
                        : 'border-purple-300 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300 font-sans">
                            🔁 Routine
                          </span>
                          {activeNow && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500 text-white font-sans">
                              ● NOW
                            </span>
                          )}
                        </div>
                        <span className="font-sans font-semibold text-slate-800 dark:text-slate-100 block mt-1 break-words">
                          {rout.name}
                        </span>
                        <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 mt-1 font-sans">
                          <span className="font-semibold text-purple-700 dark:text-purple-400 font-mono">
                            {formatTime12Hour(rout.time || '07:00')}
                          </span>
                          <span>&bull; {rout.defaultDuration}m</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => completeRoutine(rout.id, liveTodayStr)}
                        title="Complete routine for today"
                        className="p-1.5 rounded bg-purple-100 hover:bg-emerald-600 text-purple-700 hover:text-white dark:bg-purple-900/50 dark:text-purple-300 dark:hover:bg-emerald-600 dark:hover:text-white transition-colors shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

            {/* Today's Day Events inside Execution Queue */}
            {todayEvents.map(evt => {
              const activeNow = isEventInActiveWindow(evt);
              return (
              <div
                key={'exec-evt-' + evt.id}
                className={`p-2.5 rounded-lg border transition-colors ${
                  activeNow
                    ? 'border-amber-500 ring-2 ring-amber-400/70 bg-amber-50 dark:bg-amber-950/40'
                    : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 font-sans">
                        📅 Event
                      </span>
                      {activeNow && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500 text-white font-sans">
                          ● NOW
                        </span>
                      )}
                      {evt.isShadow && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300 font-sans">
                          Shadow
                        </span>
                      )}
                    </div>
                    <span className="font-sans font-semibold text-slate-800 dark:text-slate-100 block mt-1 break-words">
                      {evt.title}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 mt-1 font-sans">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400 font-mono">
                        {formatTime12Hour(evt.time)}
                      </span>
                      <span>&bull; {evt.duration}m</span>
                      {evt.repeat && evt.repeat !== 'none' && (
                        <span className="capitalize">&bull; 🔁 {evt.repeat}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              );
            })}

            {/* Remaining Queue Items (#3+) */}
            {nextInQueue.map((task, idx) => {
              const activeNow = isTaskInActiveWindow(task);
              return (
              <div
                key={task.id}
                className={`p-2.5 rounded-lg border transition-colors ${
                  activeNow
                    ? 'border-amber-500 ring-2 ring-amber-400/70 bg-amber-50 dark:bg-amber-950/35'
                    : task.isEmptyTimeTask
                    ? 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start space-x-2 min-w-0 flex-1">
                    <span className="font-bold text-slate-500 min-w-[1.25rem] shrink-0">
                      #{idx + 3}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-sans font-semibold text-slate-800 dark:text-slate-200 block break-words">
                          {task.title}
                        </span>
                        {activeNow && (
                          <span className="text-[9px] font-mono bg-amber-500 text-white px-1.5 py-0.2 rounded uppercase font-bold">
                            ● NOW
                          </span>
                        )}
                        {task.isEmptyTimeTask && (
                          <span className="text-[9px] font-mono bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 px-1.5 py-0.2 rounded uppercase font-bold">
                            Empty Fallback
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 mt-1 font-sans">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 font-mono">{formatTime12Hour(task.sdt)}</span>
                        <span>&bull; {task.estimatedDuration}m</span>
                        {getTaskLegsTotalMinutes(task, nowMs) > 0 && (
                          <span className="text-blue-600 dark:text-blue-400 font-semibold">• {getTaskLegsTotalMinutes(task, nowMs)}m logged</span>
                        )}
                        {task.itemType === 'reminder' && (
                          <span className="text-rose-600 font-semibold">• 🚨 Urgent Reminder</span>
                        )}
                        {task.isShadow && (
                          <span className="text-violet-600 font-semibold">• Shadow</span>
                        )}
                        {task.estimatedDuration === 0 && !task.isEmptyTimeTask && (
                          <span className="text-blue-500 font-semibold">• (0m Checkpoint)</span>
                        )}
                        {task.pushToCalendar && <span>&bull; ⇄ Sync</span>}
                      </div>
                    </div>
                  </div>
                  {/* Move Up, Move Down, Promote, Delete */}
                  <div className="flex items-center space-x-0.5 font-sans">
                    {!task.isEmptyTimeTask && (
                      <>
                        <button
                          onClick={() => moveTaskUp(task.id)}
                          title="Move Up in Queue"
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-blue-600"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => moveTaskDown(task.id)}
                          title="Move Down in Queue"
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-blue-600"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => promoteTaskToFocus(task.id)}
                      title="Promote to focus (runs simultaneously if one task is Shadow)"
                      className="p-1 text-slate-400 hover:text-blue-600 ml-0.5"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                    {!task.isEmptyTimeTask && (
                      <>
                        <button
                          onClick={() => returnTaskToInventory(task.id)}
                          title="Move back to Task Inventory"
                          className="p-1 text-slate-400 hover:text-indigo-600"
                        >
                          <Archive className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => deleteTask(task.id)}
                          title="Remove"
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
              );
            })}

            {!currentTask && !upNextTask && nextInQueue.length === 0 && (
              <div className="text-center py-8 text-slate-400 font-sans text-xs">
                Queue is empty.
              </div>
            )}
            </div>
          </div>

          {/* Bottom-Right: Task Inventory (Directly below Next in Queue) */}
          {(() => {
            const liveGoalsList = goals;
            const inventoryGoalIds = Array.from(
              new Set(inventoryTasks.map(t => t.goalId).filter((gId): gId is string => Boolean(gId)))
            );
            const activeInventoryGoalFilter =
              inventoryGoalFilter === 'all' || inventoryGoalIds.includes(inventoryGoalFilter)
                ? inventoryGoalFilter
                : 'all';
            const filteredInventory =
              activeInventoryGoalFilter === 'all'
                ? inventoryTasks
                : inventoryTasks.filter(t => t.goalId === activeInventoryGoalFilter);

            const inventoryGroups: { key: string; goalId?: string; label: string; items: Task[] }[] = [];
            const groupMap = new Map<string, { key: string; goalId?: string; label: string; items: Task[] }>();

            for (const inv of filteredInventory) {
              const gKey = inv.goalId || '__general__';
              let group = groupMap.get(gKey);
              if (!group) {
                const g = inv.goalId ? goals.find(item => item.id === inv.goalId) : undefined;
                const label = g ? g.name.split('—')[0].trim() : 'General / Unassigned';
                group = { key: gKey, goalId: inv.goalId, label, items: [] };
                groupMap.set(gKey, group);
                inventoryGroups.push(group);
              }
              group.items.push(inv);
            }

            const handleQuickAddInventoryTask = (goalIdForGroup?: string) => {
              const trimmed = newInvTitle.trim();
              if (!trimmed) return;
              const dur = Math.max(0, Number(newInvDuration) || 30);
              const linkedGoal = goalIdForGroup ? liveGoalsList.find(g => g.id === goalIdForGroup) : undefined;
              addTask({
                itemType: linkedGoal?.type === 'routine' ? 'routine' : 'regular',
                title: trimmed,
                description: linkedGoal ? `Inventory task for goal "${linkedGoal.name}".` : 'Added directly to Task Inventory.',
                goalId: goalIdForGroup,
                estimatedDuration: dur,
                taskQuantity: 1,
                repeat: 'none',
                reminder: { enabled: false, frequency: 'once', date: '', time: '', durationMinutes: 0 },
                pushToCalendar: false,
                dayTypeTag: 'both',
                status: 'inventory'
              });
              setNewInvTitle('');
              setAddingInvGoalId(null);
            };

            const handleDeleteInventoryGroup = (label: string, items: Task[]) => {
              if (items.length === 0) return;
              if (
                window.confirm(
                  `Delete all ${items.length} inventory task(s) in "${label}"?`
                )
              ) {
                deleteTasks(items.map(t => t.id));
              }
            };

            return (
              <div className="lg:flex-[2] lg:min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:overflow-hidden">
                <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-indigo-50/60 dark:bg-indigo-950/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Archive className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 font-mono">
                        Task Inventory
                      </h2>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      {filteredInventory.length > 0 && (
                        <button
                          onClick={() => pushInventoryTaskToQueue(filteredInventory[0].id)}
                          title="Push next inventory task into Next in Queue"
                          className="flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-sans font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
                        >
                          <ArrowUpRight className="w-3 h-3" />
                          <span>Push Next</span>
                        </button>
                      )}
                      {filteredInventory.length > 1 && (
                        <button
                          onClick={() =>
                            handleDeleteInventoryGroup(
                              activeInventoryGoalFilter === 'all'
                                ? 'All Filtered Inventory'
                                : inventoryGroups[0]?.label || 'Selected Goal',
                              filteredInventory
                            )
                          }
                          title="Delete all tasks currently shown in Task Inventory"
                          className="flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-sans font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 dark:text-rose-300 dark:border-rose-800 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete Group</span>
                        </button>
                      )}
                      <span className="text-[11px] font-mono font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 px-2 py-0.5 rounded-full">
                        {filteredInventory.length}
                      </span>
                    </div>
                  </div>

                  {inventoryGoalIds.length > 0 && (
                    <select
                      value={activeInventoryGoalFilter}
                      onChange={e => setInventoryGoalFilter(e.target.value)}
                      className="w-full text-[11px] font-sans px-2 py-1 rounded border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      <option value="all">All Goals ({inventoryTasks.length})</option>
                      {inventoryGoalIds.map(gId => {
                        const g = goals.find(item => item.id === gId);
                        const count = inventoryTasks.filter(t => t.goalId === gId).length;
                        return (
                          <option key={gId} value={gId}>
                            {g ? g.name.split('—')[0].trim() : gId} ({count})
                          </option>
                        );
                      })}
                    </select>
                  )}

                  {/* Quick-surface goals with Dual Effort & Tasks quotas that currently have 0 inventory tasks */}
                  {(() => {
                    const unpopulated = liveGoalsList
                      .map(g => {
                        if (g.metricType !== 'dual_effort_tasks' || !g.targetHours || !g.targetTasks) return null;
                        const linked = tasks.filter(t => !t.isPastSnapshot && t.goalId === g.id);
                        const invCount = linked.filter(t => t.status === 'inventory').length;
                        if (invCount > 0) return null;
                        const consumed = Math.max(g.completedTasksCount || 0, linked.length);
                        const remaining = Math.max(0, Math.floor(g.targetTasks) - consumed);
                        if (remaining <= 0) return null;
                        const remHrs = Math.max(0.25, g.targetHours - (g.loggedHours || 0));
                        return { goal: g, remaining, remHrs };
                      })
                      .filter((x): x is { goal: typeof liveGoalsList[number]; remaining: number; remHrs: number } => Boolean(x));

                    if (unpopulated.length === 0) return null;
                    return (
                      <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5 font-sans">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                          Goals With Unpopulated Quota (0 in Inventory)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {unpopulated.map(({ goal: ug, remaining, remHrs }) => (
                            <button
                              key={ug.id}
                              onClick={() => {
                                generateInventoryTasksForGoal(ug.id);
                                setInventoryGoalFilter(ug.id);
                              }}
                              className="inline-flex items-center space-x-1 px-2 py-1 rounded text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition-colors"
                              title={`Generate ${remaining} inventory tasks (${remHrs}h remaining) for ${ug.name}`}
                            >
                              <span>
                                🎯 {ug.name.split('—')[0].trim()} · Populate {remaining} ({remHrs}h)
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="lg:flex-1 lg:overflow-y-auto p-3 space-y-3 font-mono text-xs">
                  {inventoryGroups.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 font-sans text-xs">
                      No tasks in inventory yet. Create a Goal or add an Inventory task.
                    </div>
                  ) : (
                    inventoryGroups.map(group => {
                      const groupGoal = group.goalId ? liveGoalsList.find(item => item.id === group.goalId) : undefined;
                      const groupConsumed = groupGoal
                        ? Math.max(
                            groupGoal.completedTasksCount || 0,
                            tasks.filter(t => !t.isPastSnapshot && t.goalId === groupGoal.id && t.status !== 'inventory').length
                          )
                        : 0;
                      const groupRemainingQuota =
                        groupGoal && groupGoal.metricType === 'dual_effort_tasks' && groupGoal.targetTasks && groupGoal.targetHours && group.items.length === 0
                          ? Math.max(0, Math.floor(groupGoal.targetTasks) - groupConsumed)
                          : 0;

                      return (
                      <div key={group.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-900/60">
                          <span className="text-[11px] font-sans font-bold text-indigo-800 dark:text-indigo-200 truncate">
                            🎯 {group.label} ({group.items.length})
                          </span>
                          <div className="flex items-center space-x-1 shrink-0">
                            {groupRemainingQuota > 0 && groupGoal && (
                              <button
                                onClick={() => generateInventoryTasksForGoal(groupGoal.id)}
                                title={`Auto-generate ${groupRemainingQuota} remaining quota tasks into Inventory`}
                                className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold bg-amber-600 hover:bg-amber-700 text-white transition-colors"
                              >
                                <span>+ Populate {groupRemainingQuota}</span>
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setAddingInvGoalId(prev => (prev === group.key ? null : group.key));
                                setNewInvTitle('');
                                setNewInvDuration('30');
                              }}
                              title={`Add task directly into ${group.label} inventory`}
                              className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-indigo-900/60 transition-colors"
                            >
                              <span>+ Task</span>
                            </button>
                            {group.items.length > 0 && (
                              <button
                                onClick={() => handleDeleteInventoryGroup(group.label, group.items)}
                                title={`Delete all ${group.items.length} task(s) in ${group.label}`}
                                className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold text-rose-600 hover:bg-rose-100 dark:text-rose-400 dark:hover:bg-rose-950/60 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete Group</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {addingInvGoalId === group.key && (
                          <div className="p-2 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 flex flex-wrap items-center gap-1.5 font-sans">
                            <input
                              type="text"
                              value={newInvTitle}
                              onChange={e => setNewInvTitle(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleQuickAddInventoryTask(group.goalId);
                                }
                              }}
                              placeholder={`New task for ${group.label}...`}
                              className="flex-1 min-w-[140px] px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                            />
                            <input
                              type="number"
                              min="1"
                              value={newInvDuration}
                              onChange={e => setNewInvDuration(e.target.value)}
                              title="Estimated duration (minutes)"
                              className="w-14 px-1.5 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                            />
                            <span className="text-[10px] text-slate-500">m</span>
                            <button
                              type="button"
                              onClick={() => handleQuickAddInventoryTask(group.goalId)}
                              className="px-2.5 py-1 rounded text-[10px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                            >
                              Add
                            </button>
                          </div>
                        )}

                        {group.items.length === 0 ? (
                          <div className="px-2.5 py-2.5 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-[11px] font-sans text-slate-500 flex flex-wrap items-center justify-between gap-2">
                            {groupRemainingQuota > 0 && groupGoal ? (
                              <>
                                <span>
                                  0 in inventory ({groupRemainingQuota} of {groupGoal.targetTasks} quota tasks unpopulated).
                                </span>
                                <button
                                  type="button"
                                  onClick={() => generateInventoryTasksForGoal(groupGoal.id)}
                                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] shadow-sm"
                                >
                                  Populate {groupRemainingQuota} Remaining Tasks
                                </button>
                              </>
                            ) : (
                              <span>
                                No backlog tasks yet — click <strong className="text-indigo-600 dark:text-indigo-400">+ Task</strong> to add one.
                              </span>
                            )}
                          </div>
                        ) : (
                          group.items.map(task => (
                          <div
                            key={task.id}
                            className="p-2 rounded-lg border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/30 dark:bg-indigo-950/20 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-sans font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {task.title}
                              </div>
                              <div className="flex items-center space-x-2 text-[10px] text-slate-500 mt-0.5">
                                <span>{task.estimatedDuration}m</span>
                              </div>
                            </div>
                            <div className="flex items-center space-x-1 shrink-0 font-sans">
                              <button
                                onClick={() => promoteTaskToFocus(task.id)}
                                title="Push directly into Active Focus (runs simultaneously with Shadow task)"
                                className="inline-flex items-center space-x-1 px-2 py-1 rounded text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                              >
                                <Play className="w-2.5 h-2.5" />
                                <span>Focus</span>
                              </button>
                              <button
                                onClick={() => pushInventoryTaskToQueue(task.id)}
                                title="Push into Next in Queue"
                                className="inline-flex items-center space-x-1 px-2 py-1 rounded text-[10px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
                              >
                                <ArrowUpRight className="w-3 h-3" />
                                <span>Push</span>
                              </button>
                              <button
                                onClick={() => deleteTask(task.id)}
                                title="Remove from inventory"
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))
                        )}
                      </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ========================================================= */}
      {/* FR-1.5 BOTTOM BAR: DAY EVENTS STRIP (Footer Panel)         */}
      {/* ========================================================= */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 font-mono text-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3 overflow-x-auto py-1">
            <span className="font-bold text-slate-700 dark:text-slate-300 shrink-0 flex items-center">
              <Calendar className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
              Day Schedule:
            </span>
            {todayScheduleItems.map(item => (
              <div
                key={'footer-' + item.id}
                className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md border shrink-0 ${
                  item.kind === 'event'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                    : 'bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 border-purple-200 dark:border-purple-800'
                }`}
              >
                {item.kind === 'routine' && <Repeat className="w-3 h-3 text-purple-600 shrink-0" />}
                <span className={`font-bold ${item.kind === 'event' ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-600 dark:text-purple-400'}`}>
                  {formatTime12Hour(item.rawTime)}
                </span>
                <span>{item.title}</span>
                <span className="text-[10px] text-slate-400">({item.duration}m)</span>
              </div>
            ))}
            {todayScheduleItems.length === 0 && (
              <span className="text-slate-400 italic font-sans text-xs">
                No events or routines scheduled for today.
              </span>
            )}
            <button
              onClick={onOpenAddEvent}
              className="text-blue-600 hover:text-blue-700 text-xs font-semibold shrink-0 pl-1 font-sans"
            >
              + Add Event
            </button>
            <button
              onClick={onOpenAddRoutine}
              className="text-purple-600 hover:text-purple-700 text-xs font-semibold shrink-0 pl-1 font-sans"
            >
              + Add Routine
            </button>
          </div>

          {/* Current Day-Type Badge */}
          <div className="flex items-center space-x-2 shrink-0">
            <span className="text-slate-500 font-sans text-xs">Day Status ({liveTodayStr}):</span>
            <button
              type="button"
              onClick={() => {
                const next =
                  liveTodayDayType === 'workday'
                    ? 'holiday'
                    : liveTodayDayType === 'holiday'
                    ? 'partial'
                    : 'workday';
                setDayClassification([liveTodayStr], next);
              }}
              title="Click to switch today's day status (Workday / Holiday / Partial)"
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border font-mono cursor-pointer transition-colors hover:opacity-90 ${
                liveTodayDayType === 'workday'
                  ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
                  : liveTodayDayType === 'holiday'
                  ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
              }`}
            >
              Day: [{liveTodayDayType.toUpperCase()}]
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
