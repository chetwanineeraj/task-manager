import { DayEvent, DayType, Routine, Task } from '../types';
import {
  extractTimePart,
  formatDate,
  getDaysInMonth,
  isDateInEffectiveRange,
  isEventForDate,
  isReminderForDate,
  isRoutineCompletedOnDate,
  isRoutineScheduledOnDate,
  isTaskCompletedOnDate,
  isTaskScheduledOnDate,
  isTaskSkippedOnDate,
  parseTimeToMinutes,
  resolveDayType
} from './dateUtils';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsLocalDateTime(dateStr: string, totalMinutes: number): string {
  const [y, m, d] = dateStr.split('-');
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}00`;
}

function formatIcsUtcStamp(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function enumerateDates(startDateStr: string, endDateStr: string): string[] {
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const dates: string[] = [];

  while (cursor <= end) {
    dates.push(formatDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export interface GenerateScheduleIcsParams {
  tasks: Task[];
  routines: Routine[];
  dayEvents: DayEvent[];
  dayClassifications: Record<string, DayType>;
  startDateStr: string;
  endDateStr: string;
  calendarName?: string;
}

export function generateScheduleIcs({
  tasks,
  routines,
  dayEvents,
  dayClassifications,
  startDateStr,
  endDateStr,
  calendarName = 'Goal-Driven Task Manager'
}: GenerateScheduleIcsParams): { icsContent: string; eventCount: number } {
  const dtStamp = formatIcsUtcStamp();
  const dates = enumerateDates(startDateStr, endDateStr);
  const liveTasks = tasks.filter(t => !t.isPastSnapshot);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Goal-Driven Task Manager//iPhone Schedule Export//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`
  ];

  let eventCount = 0;

  const pushVEvent = (
    uid: string,
    summary: string,
    description: string,
    dateStr: string,
    startMinutes: number,
    durationMinutes: number
  ) => {
    const safeDuration = Math.max(5, durationMinutes || 15);
    const dtStart = formatIcsLocalDateTime(dateStr, startMinutes);
    const dtEnd = formatIcsLocalDateTime(dateStr, startMinutes + safeDuration);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}@goal-driven-task-manager`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${dtStart}`);
    lines.push(`DTEND:${dtEnd}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    if (description) {
      lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
    }
    lines.push('BEGIN:VALARM');
    lines.push('TRIGGER:-PT0M');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText(summary)}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
    eventCount += 1;
  };

  for (const dateStr of dates) {
    const dayType = resolveDayType(dateStr, dayClassifications);

    // 1. Scheduled Tasks & Reminders
    for (const task of liveTasks) {
      if (!isTaskScheduledOnDate(task, dateStr, dayType)) continue;
      if (isTaskCompletedOnDate(task, dateStr) || isTaskSkippedOnDate(task, dateStr)) continue;

      const reminderMatch = isReminderForDate(task.reminder, dateStr, dayType);
      const timeStr =
        (reminderMatch && task.reminder?.time) || extractTimePart(task.sdt) || '09:00';
      const parsedMins = parseTimeToMinutes(timeStr);
      const startMinutes = parsedMins < 9999 ? parsedMins : 9 * 60;
      const duration =
        (reminderMatch && task.reminder?.durationMinutes) || task.estimatedDuration || 15;
      const prefix = task.reminder?.enabled ? '⏰ ' : '';

      pushVEvent(
        `task-${task.id}-${dateStr}`,
        `${prefix}${task.title}`,
        task.description || '',
        dateStr,
        startMinutes,
        duration
      );
    }

    // 2. Scheduled Routines
    for (const routine of routines) {
      if (!isRoutineScheduledOnDate(routine, dateStr, dayType)) continue;
      if (isRoutineCompletedOnDate(routine, dateStr)) continue;

      const parsedMins = parseTimeToMinutes(routine.time || '08:00');
      const startMinutes = parsedMins < 9999 ? parsedMins : 8 * 60;
      pushVEvent(
        `routine-${routine.id}-${dateStr}`,
        `🔁 ${routine.name}`,
        `Routine (${routine.frequency})`,
        dateStr,
        startMinutes,
        routine.defaultDuration || 15
      );
    }

    // 3. Day Events
    for (const ev of dayEvents) {
      if (!isDateInEffectiveRange(dateStr, ev.effectiveFrom, ev.effectiveUntil)) continue;
      if (!isEventForDate(ev, dateStr, dayType)) continue;

      const parsedMins = parseTimeToMinutes(ev.time || '09:00');
      const startMinutes = parsedMins < 9999 ? parsedMins : 9 * 60;
      pushVEvent(
        `event-${ev.id}-${dateStr}`,
        `📅 ${ev.title}`,
        `Day Event (${ev.dayTypeLabel})`,
        dateStr,
        startMinutes,
        ev.duration || 30
      );
    }
  }

  lines.push('END:VCALENDAR');
  return {
    icsContent: lines.join('\r\n') + '\r\n',
    eventCount
  };
}

export function getMonthRangeForDate(dateStr: string): { startDateStr: string; endDateStr: string } {
  const [y, m] = dateStr.split('-').map(Number);
  const days = getDaysInMonth(y, m - 1);
  const mm = String(m).padStart(2, '0');
  return {
    startDateStr: `${y}-${mm}-01`,
    endDateStr: `${y}-${mm}-${String(days).padStart(2, '0')}`
  };
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
