import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayEvent, Routine, Task } from '../../types';
import {
  formatTime12Hour,
  getDaysInMonth,
  getTaskDurationOnDate,
  getTodayDateStr,
  isEventForDate,
  isRoutineCompletedOnDate,
  isRoutineScheduledOnDate,
  isTaskScheduledOnDate,
  isTaskSkippedOnDate,
  parseTimeToMinutes,
  resolveDayType
} from '../../utils/dateUtils';
import {
  isNativeIOSApp,
  syncNativeMasterSnapshot,
  replaceNativeNotificationsByPrefix,
  cancelNativeNotification,
  cancelNativeNotificationsByPrefix,
  endNativeLiveActivity
} from '../../utils/iosBridge';
import {
  Archive,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Home,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Send,
  Sparkles,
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

type QueuePreviewItem =
  | { kind: 'task'; id: string; title: string; timeMinutes: number; task: Task }
  | { kind: 'routine'; id: string; title: string; timeMinutes: number; routine: Routine };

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
    concurrentFocusTasks,
    previousTask,
    completedTasks,
    upNextTask,
    nextInQueue,
    tasks,
    goals,
    routines,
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
    completeRoutine,
    toggleDayEventComplete,
    addNote
  } = usePlanner();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [noteText, setNoteText] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [pickerToast, setPickerToast] = useState<string | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [eventsModal, setEventsModal] = useState<EventsModalMode>(null);
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [inventoryGoalFilter, setInventoryGoalFilter] = useState<string>('all');
  const [nextQueuePreviewIdx, setNextQueuePreviewIdx] = useState<number>(0);
  const [prevQueuePreviewIdx, setPrevQueuePreviewIdx] = useState<number>(0);

  // Separate main (regular) focus task from shadow focus task(s) so action buttons always act on the main task
  const isTaskShadow = (t?: Task | null) => {
    if (!t) return false;
    const g = t.goalId ? goals.find(goal => goal.id === t.goalId) : undefined;
    return Boolean(t.isShadow || g?.isShadow);
  };

  const allActiveFocus = useMemo(() => {
    const list: Task[] = [];
    if (currentTask) list.push(currentTask);
    for (const ct of concurrentFocusTasks) {
      if (!list.some(item => item.id === ct.id)) list.push(ct);
    }
    return list;
  }, [currentTask, concurrentFocusTasks]);

  const regularFocus = allActiveFocus.find(t => !isTaskShadow(t)) || null;
  const mainTask = regularFocus || allActiveFocus[0] || null;

  // True wall-clock timer: always computed from persisted timerStartedAt / activeLegStartedAt
  const activeStartIso = mainTask?.timerStartedAt || mainTask?.activeLegStartedAt;
  const isTimerRunning = Boolean(activeStartIso);

  useEffect(() => {
    const syncClock = () => setNowMs(Date.now());
    syncClock();
    const id = window.setInterval(syncClock, isTimerRunning ? 1000 : 30000);
    window.addEventListener('focus', syncClock);
    document.addEventListener('visibilitychange', syncClock);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, [isTimerRunning]);

  const nowDate = new Date(nowMs);
  const todayStr = getTodayDateStr(nowDate);
  const todayDayType = resolveDayType(todayStr, dayClassifications);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const isInTimeWindowNow = (startTime?: string, endTime?: string, durationMins?: number) => {
    if (!startTime) return false;
    const startMin = parseTimeToMinutes(startTime);
    if (startMin >= 9999) return false;
    let endMin = startMin + Math.max(1, durationMins || 30);
    if (endTime) {
      const parsedEnd = parseTimeToMinutes(endTime);
      if (parsedEnd < 9999 && parsedEnd > startMin) endMin = parsedEnd;
    }
    return nowMinutes >= startMin && nowMinutes <= endMin;
  };

  // Show ALL concurrent Shadow tasks:
  // 1) Any in_progress Shadow task
  // 2) Any pending Shadow task whose scheduled window overlaps current time
  const activeShadowTasks = allActiveFocus.filter(t => t.id !== mainTask?.id && isTaskShadow(t));
  const pendingShadowNow = tasks.filter(
    t =>
      !t.isPastSnapshot &&
      t.status === 'pending' &&
      t.id !== mainTask?.id &&
      !activeShadowTasks.some(a => a.id === t.id) &&
      isTaskShadow(t) &&
      isTaskScheduledOnDate(t, todayStr, todayDayType) &&
      !isTaskSkippedOnDate(t, todayStr) &&
      isInTimeWindowNow(t.sdt, t.edt, t.estimatedDuration || t.reminder?.durationMinutes)
  );
  const shadowFocusTasks = [...activeShadowTasks, ...pendingShadowNow];

  // Also show any Shadow DayEvents active right now
  const shadowEventsNow = dayEvents.filter(
    e =>
      !e.isPastSnapshot &&
      Boolean(e.isShadow) &&
      isEventForDate(e, todayStr, todayDayType) &&
      isInTimeWindowNow(e.time, undefined, e.duration)
  );

  const runningDeltaSeconds = activeStartIso
    ? Math.max(0, Math.floor((nowMs - new Date(activeStartIso).getTime()) / 1000))
    : 0;
  const elapsedSeconds = (mainTask?.accumulatedActiveSeconds || 0) + runningDeltaSeconds;

  const formatTimer = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Merge queued tasks + today's uncompleted routines chronologically for Next preview
  const queuePreviewList = useMemo<QueuePreviewItem[]>(() => {
    const queuedTasks = [upNextTask, ...nextInQueue]
      .filter((t): t is Task => Boolean(t && t.id !== mainTask?.id && !shadowFocusTasks.some(s => s.id === t.id)))
      .map(t => ({
        kind: 'task' as const,
        id: t.id,
        title: t.title,
        timeMinutes: parseTimeToMinutes(t.sdt || '23:59'),
        task: t
      }));

    const todayRoutines = routines
      .filter(
        r =>
          !r.isPastSnapshot &&
          isRoutineScheduledOnDate(r, todayStr, todayDayType) &&
          !isRoutineCompletedOnDate(r, todayStr)
      )
      .map(r => ({
        kind: 'routine' as const,
        id: `rout-${r.id}`,
        title: r.name,
        timeMinutes: parseTimeToMinutes(r.time || '07:00'),
        routine: r
      }));

    return [...queuedTasks, ...todayRoutines].sort((a, b) => a.timeMinutes - b.timeMinutes);
  }, [upNextTask, nextInQueue, mainTask?.id, shadowFocusTasks, routines, todayStr, todayDayType]);

  const prevCompletedList = useMemo<Task[]>(() => {
    const list = completedTasks
      .filter(t => !t.isPastSnapshot && !t.isEmptyTimeTask && (t.status === 'completed' || t.status === 'skipped'))
      .slice()
      .sort((a, b) => {
        const aTs = a.completedAt ? new Date(a.completedAt).getTime() : 0;
        const bTs = b.completedAt ? new Date(b.completedAt).getTime() : 0;
        if (bTs !== aTs) return bTs - aTs;
        return b.order - a.order;
      });
    if (previousTask && !list.some(t => t.id === previousTask.id)) {
      list.unshift(previousTask);
    }
    return list;
  }, [completedTasks, previousTask]);

  const safePrevIdx = prevCompletedList.length > 0 ? prevQueuePreviewIdx % prevCompletedList.length : 0;
  const displayedPrevTask = prevCompletedList[safePrevIdx] || null;

  const safePreviewIdx = queuePreviewList.length > 0 ? nextQueuePreviewIdx % queuePreviewList.length : 0;
  const displayedNextItem = queuePreviewList[safePreviewIdx] || null;

  useEffect(() => {
    setNextQueuePreviewIdx(0);
    setPrevQueuePreviewIdx(0);
  }, [mainTask?.id]);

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
    const goal = mainTask?.goalId ? goals.find(g => g.id === mainTask.goalId) : undefined;
    addNote({
      content: noteText.trim(),
      noteType: mainTask ? 'task' : 'general',
      taskId: mainTask?.id,
      taskTitle: mainTask?.title,
      goalId: mainTask?.goalId,
      goalName: goal?.name,
      source: 'web'
    });
    setNoteText('');
    setNoteSaved(true);
    window.setTimeout(() => setNoteSaved(false), 1800);
  };

  // Sync live Master View state to native iOS Home Widget + Dynamic Island Live Activity
  useEffect(() => {
    if (!isNativeIOSApp()) return;
    if (!mainTask) {
      endNativeLiveActivity();
    }
    const goalName = mainTask?.goalId ? goals.find(g => g.id === mainTask.goalId)?.name || null : null;
    const shadowParts = [
      ...shadowFocusTasks.map(s => s.title),
      ...shadowEventsNow.map(e => `📅 ${e.title}`)
    ];
    syncNativeMasterSnapshot({
      taskId: mainTask?.id || null,
      title: mainTask ? mainTask.title : 'All queued tasks completed!',
      shadowTitle: shadowParts.length > 0 ? shadowParts.join(' · ') : null,
      goalName,
      isRunning: isTimerRunning,
      timerStartedAtIso: activeStartIso || null,
      accumulatedSeconds: mainTask?.accumulatedActiveSeconds || 0,
      estimatedMinutes: mainTask?.estimatedDuration || 0,
      prevTitle: displayedPrevTask?.title || null,
      nextTitle: displayedNextItem?.title || null,
      endedEvents: pastEvents.length,
      dueEvents: dueEvents.length,
      nextEvents: nextEvents.length,
      invGoals: inventoryGoalCount,
      invTasks: inventoryTasks.length,
      invHours: inventoryTotalHours,
      topMonthlyGoals: topMonthlyGoals.map(g => ({
        label: g.label,
        count: g.taskCount,
        minutes: g.minutes
      }))
    });
  }, [
    mainTask?.id,
    mainTask?.title,
    mainTask?.goalId,
    mainTask?.accumulatedActiveSeconds,
    mainTask?.estimatedDuration,
    isTimerRunning,
    activeStartIso,
    shadowFocusTasks.length,
    shadowEventsNow.length,
    displayedPrevTask?.title,
    displayedNextItem?.title,
    pastEvents.length,
    dueEvents.length,
    nextEvents.length,
    inventoryGoalCount,
    inventoryTasks.length,
    inventoryTotalHours,
    topMonthlyGoals,
    goals
  ]);

  // Handle action buttons tapped from native iOS Notifications or Home Widget deep links
  useEffect(() => {
    if (!isNativeIOSApp()) return;
    window.__handleNativeAction = ({ action, taskId }) => {
      const targetId = taskId || mainTask?.id;
      const targetTask = targetId ? tasks.find(t => t.id === targetId && !t.isPastSnapshot) : mainTask;
      if (action === 'toggle_timer' && targetTask) {
        const running = Boolean(targetTask.timerStartedAt || targetTask.activeLegStartedAt);
        if (running) {
          if (targetTask.timerStartedAt) pauseTaskTimer(targetTask.id);
          if (targetTask.activeLegStartedAt) pauseTaskLeg(targetTask.id);
        } else {
          startTaskTimer(targetTask.id);
          startTaskLeg(targetTask.id);
        }
      } else if (action === 'return_queue' && targetTask) {
        returnTaskToQueue(targetTask.id);
      } else if (action === 'return_inv' && targetTask) {
        returnTaskToInventory(targetTask.id);
      } else if (action === 'complete' && targetTask) {
        onPromptCompleteTask(targetTask);
      } else if (action === 'quick_note' || action === 'add_note') {
        window.setTimeout(() => {
          noteInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          noteInputRef.current?.focus();
        }, 120);
      }
    };
    return () => {
      delete window.__handleNativeAction;
    };
  }, [
    mainTask,
    tasks,
    startTaskTimer,
    pauseTaskTimer,
    startTaskLeg,
    pauseTaskLeg,
    returnTaskToQueue,
    returnTaskToInventory,
    onPromptCompleteTask
  ]);

  // Play a short double-chime inside the app when a running task finishes its allocated time
  const alarmTimeoutRef = useRef<number | null>(null);
  const playTaskDoneChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [0, 0.25].forEach(offset => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(offset === 0 ? 880 : 1174.66, ctx.currentTime + offset);
        gain.gain.setValueAtTime(0.18, ctx.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.23);
      });
    } catch {
      // Audio playback blocked or unsupported — native notification still fires
    }
  };

  // Schedule/cancel native iOS alarm notification (with sound + Start/Stop/Complete actions)
  // whenever the active task starts, pauses, changes, or updates its duration.
  useEffect(() => {
    if (alarmTimeoutRef.current !== null) {
      window.clearTimeout(alarmTimeoutRef.current);
      alarmTimeoutRef.current = null;
    }

    if (!mainTask || !isTimerRunning || !activeStartIso || !mainTask.estimatedDuration || mainTask.estimatedDuration <= 0) {
      if (isNativeIOSApp()) {
        cancelNativeNotificationsByPrefix('task-end-');
      }
      return;
    }

    const targetSec = Math.max(1, mainTask.estimatedDuration * 60);
    const startMs = new Date(activeStartIso).getTime();
    const elapsedSec = (mainTask.accumulatedActiveSeconds || 0) + Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    const remainingSec = targetSec - elapsedSec;

    if (remainingSec <= 0) {
      if (isNativeIOSApp()) {
        cancelNativeNotification(`task-end-${mainTask.id}`);
      }
      return;
    }

    const fireAtIso = new Date(Date.now() + remainingSec * 1000).toISOString();
    if (isNativeIOSApp()) {
      const items = [
        {
          id: `task-end-${mainTask.id}`,
          title: `⏰ Time's up: ${mainTask.title}`,
          body: `Allocated ${mainTask.estimatedDuration}m finished — stop or mark complete.`,
          fireAtIso,
          taskId: mainTask.id,
          withTaskActions: true,
          urgent: true,
          alarmSound: true
        }
      ];

      // 5-Minute "Wrap-Up + Breadcrumb" Warning (gentle default sound + note shortcut)
      if (remainingSec > 300) {
        items.push({
          id: `task-end-warn-${mainTask.id}`,
          title: `📝 5 min left: ${mainTask.title}`,
          body: 'Wrap up and jot a 1-line "where I stopped" breadcrumb note.',
          fireAtIso: new Date(Date.now() + (remainingSec - 300) * 1000).toISOString(),
          taskId: mainTask.id,
          withTaskActions: false,
          urgent: false,
          alarmSound: false,
          category: 'TASK_WARNING_CATEGORY'
        } as typeof items[number]);
      }

      replaceNativeNotificationsByPrefix('task-end-', items);
    }

    alarmTimeoutRef.current = window.setTimeout(() => {
      playTaskDoneChime();
    }, remainingSec * 1000);

    return () => {
      if (alarmTimeoutRef.current !== null) {
        window.clearTimeout(alarmTimeoutRef.current);
        alarmTimeoutRef.current = null;
      }
    };
  }, [
    mainTask?.id,
    mainTask?.title,
    mainTask?.estimatedDuration,
    mainTask?.accumulatedActiveSeconds,
    isTimerRunning,
    activeStartIso
  ]);

  // Schedule a SEPARATE native iOS notification for each upcoming event today
  const upcomingEventsKey = useMemo(
    () => nextEvents.map(e => `${e.id}:${e.time || ''}:${e.duration || 30}:${e.title}`).join('|'),
    [nextEvents]
  );

  useEffect(() => {
    if (!isNativeIOSApp()) return;
    const now = new Date();
    const items = nextEvents
      .map(ev => {
        const startMin = parseTimeToMinutes(ev.time || '');
        if (startMin >= 9999) return null;
        const fireDate = new Date(now);
        fireDate.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
        if (fireDate.getTime() <= now.getTime() + 1000) return null;

        const dur = Math.max(1, ev.duration || 30);
        return {
          id: `event-start-${ev.id}-${todayStr}`,
          title: `📅 Upcoming: ${ev.title}`,
          body: `Starts at ${formatTime12Hour(ev.time || '09:00')} (${dur}m)`,
          fireAtIso: fireDate.toISOString(),
          withTaskActions: false,
          urgent: true
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    replaceNativeNotificationsByPrefix('event-start-', items);
  }, [upcomingEventsKey, todayStr]);

  const modalEvents =
    eventsModal === 'past' ? pastEvents : eventsModal === 'due' ? dueEvents : nextEvents;
  const modalTitle =
    eventsModal === 'past'
      ? `Events Ended (${pastEvents.length})`
      : eventsModal === 'due'
      ? `Events Due Now (${dueEvents.length})`
      : `Events Next (${nextEvents.length})`;

  // Decision-Zero Next Task Picker:
  // Picks the single best task using free minutes before the next event + monthly goal allocation pressure
  const handleDecisionZeroPick = () => {
    const queueCandidates = [upNextTask, ...nextInQueue].filter(
      (t): t is Task => Boolean(t && t.id !== mainTask?.id && !t.isPastSnapshot && t.status !== 'completed')
    );
    const candidates = queueCandidates.length > 0 ? queueCandidates : inventoryTasks.filter(t => !t.isPastSnapshot && t.status !== 'completed');
    if (candidates.length === 0) {
      setPickerToast('No queued or inventory tasks left to pick!');
      window.setTimeout(() => setPickerToast(null), 2800);
      return;
    }

    // Free minutes until the next upcoming event today
    let freeMinutes: number | null = null;
    let nextEventTitle: string | null = null;
    const soonestEv = nextEvents
      .map(ev => ({ ev, startMin: parseTimeToMinutes(ev.time || '') }))
      .filter(x => x.startMin < 9999 && x.startMin > nowMinutes)
      .sort((a, b) => a.startMin - b.startMin)[0];
    if (soonestEv) {
      freeMinutes = soonestEv.startMin - nowMinutes;
      nextEventTitle = soonestEv.ev.title;
    }

    // Score each candidate
    const goalMinMap = new Map<string, number>();
    topMonthlyGoals.forEach(g => goalMinMap.set(g.key, g.minutes));

    const scored = candidates.map((task, idx) => {
      let score = 0;
      const dur = Math.max(5, task.estimatedDuration || 30);
      if (freeMinutes !== null) {
        if (dur <= freeMinutes) {
          score += 50;
          // Prefer snug fits without wasting too much gap
          score += Math.max(0, 20 - Math.abs(freeMinutes - dur) / 5);
        } else {
          score -= 25;
        }
      }
      const gKey = task.goalId || '__general__';
      const gMins = goalMinMap.get(gKey) || 0;
      score += Math.min(30, gMins / 30);
      if (task.goalId) score += 10;
      // Gentle bias toward queue order
      score += Math.max(0, 10 - idx);
      return { task, score, dur };
    });

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0].task;
    promoteTaskToFocus(best.id);

    const reason =
      freeMinutes !== null && (best.estimatedDuration || 30) <= freeMinutes
        ? `fits ${freeMinutes}m before "${nextEventTitle}"`
        : freeMinutes !== null
        ? `top priority (${freeMinutes}m until "${nextEventTitle}")`
        : `top monthly goal pick (${best.estimatedDuration || 30}m)`;
    setPickerToast(`⚡ Focused "${best.title}" — ${reason}`);
    window.setTimeout(() => setPickerToast(null), 3800);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans">
      {/* 7. Minimal Top Menu: Home Icon (Normal View) on left + 4 quick-add buttons + Decision-Zero picker on right */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2.5 sticky top-0 z-30 shadow-sm">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('exec')}
              title="Switch to Normal View"
              aria-label="Normal View"
              className="p-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white transition-colors shrink-0"
            >
              <Home className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenAddTask}
              className="flex items-center space-x-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Task</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddGoal}
              className="flex items-center space-x-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Goal</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddRoutine}
              className="flex items-center space-x-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Routine</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddEvent}
              className="flex items-center space-x-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Event</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleDecisionZeroPick}
            title="Decision-Zero: pick the best next task right now"
            aria-label="Decision-Zero Next Task Picker"
            className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shrink-0 shadow-sm transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pick</span>
          </button>
        </div>
        {pickerToast && (
          <div className="max-w-5xl mx-auto mt-2 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-[11px] font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
            <span className="truncate">{pickerToast}</span>
            <button
              type="button"
              onClick={() => setPickerToast(null)}
              className="text-amber-700 dark:text-amber-300 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* Main Single-Page Master Grid */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 space-y-4">
        {/* 1. Active Task Card (main task with 4 small buttons + shadow task alongside in light grey) */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-blue-500/70 shadow-md p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2
              className={`text-xl sm:text-2xl font-extrabold tracking-tight break-words min-w-0 ${
                mainTask && isTaskShadow(mainTask)
                  ? 'text-slate-400 dark:text-slate-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {mainTask ? mainTask.title : 'No active task'}
            </h2>
            {mainTask && (
              <span className="shrink-0 font-mono text-sm sm:text-base font-extrabold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-lg">
                {formatTimer(elapsedSeconds)}
              </span>
            )}
          </div>

          {/* Simultaneous Shadow Task(s) & Shadow Event(s) shown in light grey */}
          {(shadowFocusTasks.length > 0 || shadowEventsNow.length > 0) && (
            <div className="mt-2 flex flex-wrap gap-2">
              {shadowFocusTasks.map(st => (
                <div
                  key={st.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-400 dark:text-slate-400"
                >
                  <span className="font-mono text-[10px] uppercase font-semibold">Shadow:</span>
                  <span className="font-medium truncate max-w-[220px]">{st.title}</span>
                </div>
              ))}
              {shadowEventsNow.map(se => (
                <div
                  key={'se-' + se.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-400 dark:text-slate-400"
                >
                  <span className="font-mono text-[10px] uppercase font-semibold">Shadow Event:</span>
                  <span className="font-medium truncate max-w-[220px]">{se.title}</span>
                </div>
              ))}
            </div>
          )}

          {mainTask && (
            <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  if (isTimerRunning) {
                    pauseTaskTimer(mainTask.id);
                    pauseTaskLeg(mainTask.id);
                  } else {
                    startTaskTimer(mainTask.id);
                    startTaskLeg(mainTask.id);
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
                onClick={() => returnTaskToQueue(mainTask.id)}
                className="flex-1 min-w-[70px] flex items-center justify-center space-x-1 px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Queue</span>
              </button>

              <button
                type="button"
                disabled={Boolean(mainTask.isEmptyTimeTask)}
                onClick={() => returnTaskToInventory(mainTask.id)}
                className="flex-1 min-w-[76px] flex items-center justify-center space-x-1 px-2 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 disabled:opacity-40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold whitespace-nowrap"
              >
                <Archive className="w-3 h-3" />
                <span>Inventory</span>
              </button>

              <button
                type="button"
                onClick={() => onPromptCompleteTask(mainTask)}
                className="flex-1 min-w-[78px] flex items-center justify-center space-x-1 px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Complete</span>
              </button>
            </div>
          )}

          {/* 2. Clickable Prev (left) & Split Next caption/title buttons (right) */}
          <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              disabled={prevCompletedList.length <= 1}
              onClick={() => setPrevQueuePreviewIdx(prev => (prev + 1) % Math.max(1, prevCompletedList.length))}
              title={
                displayedPrevTask
                  ? prevCompletedList.length > 1
                    ? `${displayedPrevTask.title} — click to browse previous completed tasks`
                    : `Previous completed: ${displayedPrevTask.title}`
                  : 'No previous completed task'
              }
              className="inline-flex items-center space-x-1 max-w-[46%] px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-70 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ChevronLeft className="w-3 h-3 shrink-0" />
              <span className="font-mono uppercase text-[10px] text-slate-500 shrink-0">
                Prev{prevCompletedList.length > 1 ? ` (${safePrevIdx + 1}/${prevCompletedList.length})` : ''}:
              </span>
              <span className="font-semibold truncate">
                {displayedPrevTask ? displayedPrevTask.title : 'None'}
              </span>
            </button>

            <div className="inline-flex items-center max-w-[52%] rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-800/70 overflow-hidden">
              <button
                type="button"
                disabled={queuePreviewList.length <= 1}
                onClick={() => setNextQueuePreviewIdx(prev => (prev + 1) % Math.max(1, queuePreviewList.length))}
                title={queuePreviewList.length > 1 ? 'Show next item in queue' : 'No more items in queue'}
                className="px-2 py-1 font-mono uppercase text-[10px] font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 border-r border-blue-200/80 dark:border-blue-800/70 shrink-0 transition-colors"
              >
                Next{queuePreviewList.length > 1 ? ` (${safePreviewIdx + 1}/${queuePreviewList.length})` : ''}:
              </button>
              <button
                type="button"
                disabled={!displayedNextItem}
                onClick={() => {
                  if (!displayedNextItem) return;
                  if (displayedNextItem.kind === 'task') {
                    promoteTaskToFocus(displayedNextItem.task.id);
                  } else {
                    completeRoutine(displayedNextItem.routine.id, todayStr);
                  }
                }}
                title={
                  displayedNextItem
                    ? displayedNextItem.kind === 'task'
                      ? `Bring "${displayedNextItem.title}" into focus`
                      : `Complete routine "${displayedNextItem.title}"`
                    : 'Queue is empty'
                }
                className="inline-flex items-center space-x-1 px-2 py-1 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-40 min-w-0 transition-colors"
              >
                {displayedNextItem?.kind === 'routine' && (
                  <Repeat className="w-3 h-3 text-purple-500 shrink-0" />
                )}
                <span className="font-semibold truncate">
                  {displayedNextItem ? displayedNextItem.title : 'None'}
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

        {/* 5. Monthly Horizon (Top 3 Goals - 3 compact single lines) & 6. Notes box (no caption) */}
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
            <textarea
              ref={noteInputRef}
              rows={4}
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder={
                mainTask ? `Write a note for "${mainTask.title}"...` : 'Write a quick note...'
              }
              className="flex-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {noteSaved ? 'Saved!' : ''}
              </span>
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
