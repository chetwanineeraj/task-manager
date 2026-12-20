import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePlanner } from '../context/PlannerContext';
import { Task } from '../types';
import {
  formatTime12Hour,
  getTodayDateStr,
  isEventForDate,
  isRoutineCompletedOnDate,
  isRoutineScheduledOnDate,
  parseTimeToMinutes,
  resolveDayType
} from '../utils/dateUtils';
import {
  cancelNativeNotification,
  cancelNativeNotificationsByPrefix,
  isNativeIOSApp,
  playNativeAlarmSound,
  replaceNativeNotificationsByPrefix,
  stopNativeAlarmSound
} from '../utils/iosBridge';

interface NativeIOSBridgeProps {
  onPromptCompleteTask: (task: Task) => void;
}

/**
 * Always-mounted component that keeps:
 * - Native iOS notifications (5-min breadcrumb warning, 20s PCM alarm.caf hard-stop,
 *   separate upcoming Event & Routine alerts)
 * - Loud foreground alarm playback (native AVAudioPlayer + unlocked Web Audio fallback)
 * - Unmissable in-app "Time's Up" banner with Stop Alarm & Complete actions
 * - Global interactive notification / widget deep-link action handler
 * active across EVERY tab/view.
 */
export const NativeIOSBridge: React.FC<NativeIOSBridgeProps> = ({ onPromptCompleteTask }) => {
  const {
    currentTask,
    concurrentFocusTasks,
    tasks,
    goals,
    routines,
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
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const [timeUpTask, setTimeUpTask] = useState<Task | null>(null);

  // Unlock Web Audio AudioContext on the first user gesture (required by iOS Safari/WKWebView)
  useEffect(() => {
    const unlock = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!webAudioCtxRef.current) {
          webAudioCtxRef.current = new AudioCtx();
        }
        if (webAudioCtxRef.current.state === 'suspended') {
          webAudioCtxRef.current.resume().catch(() => {});
        }
      } catch {
        // Ignore audio unlock errors
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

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

  const upcomingScheduleAlerts = useMemo(() => {
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const evItems = dayEvents
      .filter(e => !e.isPastSnapshot && isEventForDate(e, todayStr, todayDayType))
      .map(e => ({
        id: `event-start-${e.id}-${todayStr}`,
        title: e.title,
        kind: 'Event',
        time: e.time || '',
        duration: Math.max(0, Number(e.duration) || 0)
      }));

    const routItems = routines
      .filter(
        r =>
          !r.isPastSnapshot &&
          isRoutineScheduledOnDate(r, todayStr, todayDayType) &&
          !isRoutineCompletedOnDate(r, todayStr)
      )
      .map(r => ({
        id: `event-start-rout-${r.id}-${todayStr}`,
        title: r.name,
        kind: 'Routine',
        time: r.time || '',
        duration: Math.max(0, Number(r.defaultDuration) || 0)
      }));

    return [...evItems, ...routItems].filter(item => {
      const startMin = parseTimeToMinutes(item.time);
      return startMin < 9999 && startMin > nowMinutes;
    });
  }, [dayEvents, routines, todayStr, todayDayType]);

  // Global interactive notification / widget deep-link handler (works from any view)
  useEffect(() => {
    if (!isNativeIOSApp()) return;
    window.__handleNativeAction = ({ action, taskId }) => {
      stopNativeAlarmSound();
      setTimeUpTask(null);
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
    // 1. Native iOS speaker alarm (works regardless of WKWebView autoplay rules)
    if (isNativeIOSApp()) {
      playNativeAlarmSound();
    }
    // 2. Unlocked Web Audio triple-beep chime (for browsers / fallback)
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = webAudioCtxRef.current || new AudioCtx();
      webAudioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      [0, 0.25, 0.5, 1.1, 1.35, 1.6].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(idx % 3 === 2 ? 1174.66 : 880, ctx.currentTime + offset);
        gain.gain.setValueAtTime(0.28, ctx.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.21);
      });
    } catch {
      // Native alarm still fires
    }
  };

  // Schedule/cancel 5-min wrap-up warning + 20s alarm.caf hard-stop notification across ALL views
  useEffect(() => {
    if (alarmTimeoutRef.current !== null) {
      window.clearTimeout(alarmTimeoutRef.current);
      alarmTimeoutRef.current = null;
    }

    if (!mainTask || !isTimerRunning || !activeStartIso || !mainTask.estimatedDuration || mainTask.estimatedDuration <= 0) {
      setTimeUpTask(null);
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

    const taskSnapshot = mainTask;
    alarmTimeoutRef.current = window.setTimeout(() => {
      playTaskDoneChime();
      setTimeUpTask(taskSnapshot);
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

  // Schedule separate native iOS notifications for every upcoming Event & Routine today
  const upcomingEventsKey = useMemo(
    () => upcomingScheduleAlerts.map(e => `${e.id}:${e.time}:${e.duration}:${e.title}`).join('|'),
    [upcomingScheduleAlerts]
  );

  useEffect(() => {
    if (!isNativeIOSApp()) return;
    const now = new Date();
    const items = upcomingScheduleAlerts
      .map(ev => {
        const startMin = parseTimeToMinutes(ev.time);
        if (startMin >= 9999) return null;
        const fireDate = new Date(now);
        fireDate.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
        if (fireDate.getTime() <= now.getTime() + 1000) return null;

        return {
          id: ev.id,
          title: `${ev.kind === 'Routine' ? '🔁' : '📅'} Upcoming ${ev.kind}: ${ev.title}`,
          body: `Starts at ${formatTime12Hour(ev.time || '09:00')} (${ev.duration}m)`,
          fireAtIso: fireDate.toISOString(),
          withTaskActions: false,
          urgent: true
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    replaceNativeNotificationsByPrefix('event-start-', items);
  }, [upcomingEventsKey, todayStr]);

  if (!timeUpTask) return null;

  return (
    <div className="fixed top-3 left-3 right-3 z-[100] max-w-md mx-auto bg-rose-600 text-white rounded-xl shadow-2xl border border-rose-400 p-3.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-extrabold uppercase tracking-wide">⏰ Time&apos;s Up!</div>
        <div className="text-sm font-bold truncate">{timeUpTask.title}</div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            stopNativeAlarmSound();
            setTimeUpTask(null);
          }}
          className="px-2.5 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-bold"
        >
          Stop
        </button>
        <button
          type="button"
          onClick={() => {
            stopNativeAlarmSound();
            const t = timeUpTask;
            setTimeUpTask(null);
            onPromptCompleteTask(t);
          }}
          className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
        >
          ✓ Done
        </button>
      </div>
    </div>
  );
};
