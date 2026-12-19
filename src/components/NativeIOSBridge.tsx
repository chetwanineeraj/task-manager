import React, { useEffect, useMemo, useRef } from 'react';
import { usePlanner } from '../context/PlannerContext';
import { Task } from '../types';
import {
  formatTime12Hour,
  getTodayDateStr,
  isEventForDate,
  parseTimeToMinutes,
  resolveDayType
} from '../utils/dateUtils';
import {
  cancelNativeNotification,
  cancelNativeNotificationsByPrefix,
  isNativeIOSApp,
  replaceNativeNotificationsByPrefix
} from '../utils/iosBridge';

interface NativeIOSBridgeProps {
  onPromptCompleteTask: (task: Task) => void;
}

/**
 * Always-mounted headless component that keeps native iOS notifications
 * (5-min wrap-up breadcrumb warning, 26s repeating `alarm.caf` task-end alarm,
 * and separate upcoming event notifications) and interactive action handlers
 * active across EVERY tab/view — not just Master View.
 */
export const NativeIOSBridge: React.FC<NativeIOSBridgeProps> = ({ onPromptCompleteTask }) => {
  const {
    currentTask,
    concurrentFocusTasks,
    tasks,
    goals,
    dayEvents,
    dayClassifications,
    setActiveTab,
    startTaskTimer,
    pauseTaskTimer,
    startTaskLeg,
    pauseTaskLeg,
    returnTaskToQueue,
    returnTaskToInventory
  } = usePlanner();

  const alarmTimeoutRef = useRef<number | null>(null);

  const isTaskShadow = (t?: Task | null) => {
    if (!t) return false;
    const g = t.goalId ? goals.find(goal => goal.id === t.goalId) : undefined;
    return Boolean(t.isShadow || g?.isShadow);
  };

  // Prefer the non-shadow focus task, matching Master View behavior
  const mainTask = useMemo(() => {
    const candidates = [currentTask, ...concurrentFocusTasks].filter(
      (t): t is Task => Boolean(t && !t.isPastSnapshot)
    );
    const unique: Task[] = [];
    const seen = new Set<string>();
    for (const t of candidates) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        unique.push(t);
      }
    }
    return unique.find(t => !isTaskShadow(t)) || unique[0] || null;
  }, [currentTask, concurrentFocusTasks, goals]);

  const activeStartIso = mainTask?.timerStartedAt || mainTask?.activeLegStartedAt || '';
  const isTimerRunning = Boolean(activeStartIso);

  const todayStr = getTodayDateStr();
  const todayDayType = resolveDayType(todayStr, dayClassifications);

  const nextEvents = useMemo(() => {
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    return dayEvents
      .filter(e => !e.isPastSnapshot && isEventForDate(e, todayStr, todayDayType))
      .filter(e => {
        const startMin = parseTimeToMinutes(e.time || '');
        return startMin < 9999 && startMin > nowMinutes;
      });
  }, [dayEvents, todayStr, todayDayType]);

  // Global interactive notification / widget deep-link handler (works from any view)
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
        setActiveTab('master');
        window.setTimeout(() => {
          window.dispatchEvent(new CustomEvent('tm:focus-quick-note'));
        }, 200);
      }
    };
    return () => {
      delete window.__handleNativeAction;
    };
  }, [
    mainTask,
    tasks,
    setActiveTab,
    startTaskTimer,
    pauseTaskTimer,
    startTaskLeg,
    pauseTaskLeg,
    returnTaskToQueue,
    returnTaskToInventory,
    onPromptCompleteTask
  ]);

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
      // Native alarm notification still fires
    }
  };

  // Schedule/cancel 5-min wrap-up warning + 26s alarm.caf hard-stop notification across ALL views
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
        cancelNativeNotification(`task-end-warn-${mainTask.id}`);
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

  // Schedule a separate native iOS notification for each upcoming event today across ALL views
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

  return null;
};
