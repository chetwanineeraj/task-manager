import { Routine, Task } from '../types';
import { formatDate, getDaysInMonth, getTaskLegsTotalMinutes, isTaskRepeating } from './dateUtils';

export interface AuditEntryItem {
  id: string;
  title: string;
  source: 'task' | 'routine' | 'active-leg' | 'empty';
  minutes: number;
  detail?: string;
}

export interface DayAuditSummary {
  dateStr: string;
  elapsedMinutes: number;
  actualLoggedMinutes: number;
  emptyTimeMinutes: number;
  silentUnloggedMinutes: number;
  passedWithoutProperLoggingMinutes: number;
  loggedPctOfElapsed: number;
  entries: AuditEntryItem[];
}

export interface RangeAuditSummary {
  startDate: string;
  endDate: string;
  elapsedMinutes: number;
  actualLoggedMinutes: number;
  emptyTimeMinutes: number;
  silentUnloggedMinutes: number;
  passedWithoutProperLoggingMinutes: number;
  loggedPctOfElapsed: number;
  days: DayAuditSummary[];
}

const getElapsedMinutesForDate = (dateStr: string, todayStr: string, nowMs: number): number => {
  if (dateStr > todayStr) return 0;
  if (dateStr < todayStr) return 1440;
  const now = new Date(nowMs);
  return Math.max(0, Math.min(1440, now.getHours() * 60 + now.getMinutes()));
};

const resolveTaskCompletionDateStr = (task: Task): string => {
  if (task.completedAt && /^\d{4}-\d{2}-\d{2}/.test(task.completedAt)) {
    return task.completedAt.slice(0, 10);
  }
  if (task.endedAt) {
    const d = new Date(task.endedAt);
    if (!Number.isNaN(d.getTime())) return formatDate(d);
  }
  if (task.sdt) return task.sdt.slice(0, 10);
  return '';
};

export const computeDayAudit = (
  dateStr: string,
  todayStr: string,
  nowMs: number,
  tasks: Task[],
  routines: Routine[]
): DayAuditSummary => {
  const elapsedMinutes = getElapsedMinutesForDate(dateStr, todayStr, nowMs);
  let actualLoggedMinutes = 0;
  let emptyTimeMinutes = 0;
  const entries: AuditEntryItem[] = [];

  for (const task of tasks) {
    if (task.isPastSnapshot) continue;

    // 1. Explicit completion logs (used by repeating tasks & Empty Time task)
    const matchingLogs = (task.completionLogs || []).filter(log => log.date === dateStr);
    if (matchingLogs.length > 0) {
      for (let i = 0; i < matchingLogs.length; i++) {
        const log = matchingLogs[i];
        const mins = Math.max(0, log.loggedMinutes ?? task.estimatedDuration ?? 0);
        if (task.isEmptyTimeTask) {
          emptyTimeMinutes += mins;
          entries.push({
            id: `${task.id}-log-${i}`,
            title: task.title,
            source: 'empty',
            minutes: mins,
            detail: log.completedAt ? `Completed at ${log.completedAt}` : 'Empty fallback'
          });
        } else {
          actualLoggedMinutes += mins;
          entries.push({
            id: `${task.id}-log-${i}`,
            title: task.title,
            source: 'task',
            minutes: mins,
            detail: log.timeLegs && log.timeLegs.length > 0
              ? `${log.timeLegs.length} Play/Pause leg${log.timeLegs.length > 1 ? 's' : ''}`
              : 'Completed log'
          });
        }
      }
    } else if (!isTaskRepeating(task) && !task.isEmptyTimeTask && task.status === 'completed') {
      // 2. One-off completed task without completionLogs
      if (resolveTaskCompletionDateStr(task) === dateStr) {
        const legSum = getTaskLegsTotalMinutes(task, nowMs);
        const mins = Math.max(0, task.loggedTimeMinutes || (legSum > 0 ? legSum : task.estimatedDuration ?? 0));
        actualLoggedMinutes += mins;
        entries.push({
          id: `${task.id}-done`,
          title: task.title,
          source: 'task',
          minutes: mins,
          detail: task.timeLegs && task.timeLegs.length > 0
            ? `${task.timeLegs.length} Play/Pause leg${task.timeLegs.length > 1 ? 's' : ''}`
            : 'Completed'
        });
      }
    }

    // 3. In-progress / queued Play/Pause legs performed on this date (before completion)
    if (task.status !== 'completed') {
      let dayLegMins = 0;
      let legCount = 0;
      for (const leg of task.timeLegs || []) {
        const d = new Date(leg.start);
        if (!Number.isNaN(d.getTime()) && formatDate(d) === dateStr) {
          dayLegMins += Math.max(0, leg.minutes);
          legCount += 1;
        }
      }
      if (task.activeLegStartedAt) {
        const d = new Date(task.activeLegStartedAt);
        if (!Number.isNaN(d.getTime()) && formatDate(d) === dateStr) {
          dayLegMins += Math.max(0, Math.round((nowMs - d.getTime()) / 60000));
          legCount += 1;
        }
      }

      if (dayLegMins > 0) {
        if (task.isEmptyTimeTask) {
          emptyTimeMinutes += dayLegMins;
          entries.push({
            id: `${task.id}-active-empty`,
            title: `${task.title} (Active/Paused)`,
            source: 'empty',
            minutes: dayLegMins,
            detail: `${legCount} leg${legCount > 1 ? 's' : ''}`
          });
        } else {
          actualLoggedMinutes += dayLegMins;
          entries.push({
            id: `${task.id}-active-legs`,
            title: `${task.title} (In Progress)`,
            source: 'active-leg',
            minutes: dayLegMins,
            detail: `${legCount} leg${legCount > 1 ? 's' : ''} logged`
          });
        }
      }
    }
  }

  // 4. Routines completed on dateStr
  for (const routine of routines) {
    if (routine.isPastSnapshot) continue;
    if (routine.completedDates?.includes(dateStr)) {
      const log = routine.completionLogs?.find(l => l.date === dateStr);
      const mins = Math.max(0, log?.loggedMinutes ?? routine.defaultDuration ?? 0);
      actualLoggedMinutes += mins;
      entries.push({
        id: `routine-${routine.id}-${dateStr}`,
        title: routine.name,
        source: 'routine',
        minutes: mins,
        detail: 'Routine completed'
      });
    }
  }

  const silentUnloggedMinutes = Math.max(0, elapsedMinutes - actualLoggedMinutes - emptyTimeMinutes);
  const passedWithoutProperLoggingMinutes = Math.max(0, elapsedMinutes - actualLoggedMinutes);
  const loggedPctOfElapsed =
    elapsedMinutes > 0 ? Math.round((actualLoggedMinutes / elapsedMinutes) * 1000) / 10 : 0;

  return {
    dateStr,
    elapsedMinutes,
    actualLoggedMinutes,
    emptyTimeMinutes,
    silentUnloggedMinutes,
    passedWithoutProperLoggingMinutes,
    loggedPctOfElapsed,
    entries: entries.sort((a, b) => b.minutes - a.minutes)
  };
};

/**
 * Returns 7 YYYY-MM-DD dates starting on Monday for the week containing anchorDateStr.
 */
export const getMondayWeekDates = (anchorDateStr: string): string[] => {
  const [y, m, d] = anchorDateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay(); // 0=Sun, 1=Mon, ...
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  dt.setDate(dt.getDate() + mondayOffset);
  const out: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(dt);
    cur.setDate(dt.getDate() + i);
    out.push(formatDate(cur));
  }
  return out;
};

export const getMonthDateRange = (yearMonth: string): string[] => {
  const [y, m] = yearMonth.split('-').map(Number);
  const count = getDaysInMonth(y, m - 1);
  return Array.from({ length: count }, (_, i) => `${yearMonth}-${String(i + 1).padStart(2, '0')}`);
};

export const computeRangeAudit = (
  dateStrings: string[],
  todayStr: string,
  nowMs: number,
  tasks: Task[],
  routines: Routine[]
): RangeAuditSummary => {
  const days = dateStrings.map(ds => computeDayAudit(ds, todayStr, nowMs, tasks, routines));
  const elapsedMinutes = days.reduce((s, d) => s + d.elapsedMinutes, 0);
  const actualLoggedMinutes = days.reduce((s, d) => s + d.actualLoggedMinutes, 0);
  const emptyTimeMinutes = days.reduce((s, d) => s + d.emptyTimeMinutes, 0);
  const silentUnloggedMinutes = days.reduce((s, d) => s + d.silentUnloggedMinutes, 0);
  const passedWithoutProperLoggingMinutes = Math.max(0, elapsedMinutes - actualLoggedMinutes);
  const loggedPctOfElapsed =
    elapsedMinutes > 0 ? Math.round((actualLoggedMinutes / elapsedMinutes) * 1000) / 10 : 0;

  return {
    startDate: dateStrings[0] || '',
    endDate: dateStrings[dateStrings.length - 1] || '',
    elapsedMinutes,
    actualLoggedMinutes,
    emptyTimeMinutes,
    silentUnloggedMinutes,
    passedWithoutProperLoggingMinutes,
    loggedPctOfElapsed,
    days
  };
};
