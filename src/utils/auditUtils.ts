import { Routine, Task, TaskTimeLeg } from '../types';
import { formatDate, getDaysInMonth } from './dateUtils';

export interface AuditEntryItem {
  id: string;
  title: string;
  source: 'task' | 'active-leg' | 'empty';
  minutes: number;
  detail?: string;
}

export interface DayAuditSummary {
  dateStr: string;
  elapsedMinutes: number;
  actualLoggedMinutes: number;
  emptyTimeMinutes: number;
  explicitEmptyTimeMinutes: number;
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
  explicitEmptyTimeMinutes: number;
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

const sumLegsList = (legs?: TaskTimeLeg[]): number =>
  (legs || []).reduce((sum, leg) => sum + Math.max(0, leg.minutes || 0), 0);

const getLegsOnDate = (task: Task, dateStr: string, nowMs: number): { minutes: number; count: number; hasRunning: boolean } => {
  let minutes = 0;
  let count = 0;
  let hasRunning = false;

  for (const leg of task.timeLegs || []) {
    const d = new Date(leg.start);
    if (!Number.isNaN(d.getTime()) && formatDate(d) === dateStr) {
      minutes += Math.max(0, leg.minutes || 0);
      count += 1;
    }
  }

  if (task.activeLegStartedAt) {
    const d = new Date(task.activeLegStartedAt);
    if (!Number.isNaN(d.getTime()) && formatDate(d) === dateStr) {
      minutes += Math.max(0, Math.round((nowMs - d.getTime()) / 60000));
      count += 1;
      hasRunning = true;
    }
  }

  return { minutes, count, hasRunning };
};

export const computeDayAudit = (
  dateStr: string,
  todayStr: string,
  nowMs: number,
  tasks: Task[],
  _routines: Routine[]
): DayAuditSummary => {
  const elapsedMinutes = getElapsedMinutesForDate(dateStr, todayStr, nowMs);
  let actualLoggedMinutes = 0;
  let explicitEmptyTimeMinutes = 0;
  const entries: AuditEntryItem[] = [];

  for (const task of tasks) {
    if (task.isPastSnapshot) continue;

    // 1. Completion logs on dateStr
    const matchingLogs = (task.completionLogs || []).filter(log => log.date === dateStr);
    if (matchingLogs.length > 0) {
      for (let i = 0; i < matchingLogs.length; i++) {
        const log = matchingLogs[i];
        const playLegMins = sumLegsList(log.timeLegs);
        const legCount = log.timeLegs?.length || 0;

        if (task.isEmptyTimeTask) {
          const mins = Math.max(0, playLegMins > 0 ? playLegMins : log.loggedMinutes ?? 0);
          explicitEmptyTimeMinutes += mins;
          entries.push({
            id: `${task.id}-log-${i}`,
            title: task.title,
            source: 'empty',
            minutes: mins,
            detail: log.completedAt ? `Empty log at ${log.completedAt}` : 'Explicit Empty Time'
          });
        } else if (playLegMins > 0) {
          actualLoggedMinutes += playLegMins;
          entries.push({
            id: `${task.id}-log-${i}`,
            title: task.title,
            source: 'task',
            minutes: playLegMins,
            detail: `${legCount} Play/Pause leg${legCount > 1 ? 's' : ''}`
          });
        } else {
          // Completed without pressing Play -> counts as Empty (reported transparently as 0 Play-logged)
          entries.push({
            id: `${task.id}-unplayed-${i}`,
            title: task.title,
            source: 'empty',
            minutes: log.loggedMinutes ?? task.estimatedDuration ?? 0,
            detail: 'Completed without Play button (counted as Empty)'
          });
        }
      }
    }

    // 2. Direct timeLegs & active running leg on dateStr
    const directLegs = getLegsOnDate(task, dateStr, nowMs);
    if (directLegs.minutes > 0) {
      if (task.isEmptyTimeTask) {
        explicitEmptyTimeMinutes += directLegs.minutes;
        entries.push({
          id: `${task.id}-active-empty`,
          title: `${task.title} (Active/Paused)`,
          source: 'empty',
          minutes: directLegs.minutes,
          detail: `${directLegs.count} Play/Pause leg${directLegs.count > 1 ? 's' : ''}`
        });
      } else {
        actualLoggedMinutes += directLegs.minutes;
        entries.push({
          id: `${task.id}-play-legs`,
          title: directLegs.hasRunning ? `${task.title} (Running)` : task.title,
          source: directLegs.hasRunning ? 'active-leg' : 'task',
          minutes: directLegs.minutes,
          detail: `${directLegs.count} Play/Pause leg${directLegs.count > 1 ? 's' : ''}`
        });
      }
    }
  }

  // All elapsed time NOT logged using the Play button on productive tasks counts as Empty Time
  const emptyTimeMinutes = Math.max(0, elapsedMinutes - actualLoggedMinutes);
  const silentUnloggedMinutes = Math.max(0, emptyTimeMinutes - explicitEmptyTimeMinutes);
  const passedWithoutProperLoggingMinutes = emptyTimeMinutes;
  const loggedPctOfElapsed =
    elapsedMinutes > 0 ? Math.round((actualLoggedMinutes / elapsedMinutes) * 1000) / 10 : 0;

  return {
    dateStr,
    elapsedMinutes,
    actualLoggedMinutes,
    emptyTimeMinutes,
    explicitEmptyTimeMinutes,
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
  const emptyTimeMinutes = Math.max(0, elapsedMinutes - actualLoggedMinutes);
  const explicitEmptyTimeMinutes = days.reduce((s, d) => s + d.explicitEmptyTimeMinutes, 0);
  const silentUnloggedMinutes = Math.max(0, emptyTimeMinutes - explicitEmptyTimeMinutes);
  const passedWithoutProperLoggingMinutes = emptyTimeMinutes;
  const loggedPctOfElapsed =
    elapsedMinutes > 0 ? Math.round((actualLoggedMinutes / elapsedMinutes) * 1000) / 10 : 0;

  return {
    startDate: dateStrings[0] || '',
    endDate: dateStrings[dateStrings.length - 1] || '',
    elapsedMinutes,
    actualLoggedMinutes,
    emptyTimeMinutes,
    explicitEmptyTimeMinutes,
    silentUnloggedMinutes,
    passedWithoutProperLoggingMinutes,
    loggedPctOfElapsed,
    days
  };
};
