import { DayType, DayTypeFilter, ReminderConfig, DayEvent, Routine, Task } from '../types';

export function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateStr(referenceDate: Date = new Date()): string {
  return formatDate(referenceDate);
}

export function getYesterdayDateStr(referenceDate: Date = new Date()): string {
  const d = new Date(referenceDate);
  d.setDate(d.getDate() - 1);
  return formatDate(d);
}

export function isDateInEffectiveRange(
  dateStr: string,
  effectiveFrom?: string,
  effectiveUntil?: string
): boolean {
  if (effectiveFrom && dateStr < effectiveFrom) return false;
  if (effectiveUntil && dateStr > effectiveUntil) return false;
  return true;
}

/**
 * If a date or datetime string ("YYYY-MM-DD" or "YYYY-MM-DD HH:mm") falls before `minDateStr`,
 * shifts its date part to `minDateStr` while preserving the time part.
 */
export function clampDateTimeToMinDate(value: string | undefined, minDateStr: string): string | undefined {
  if (!value || !value.trim()) return value;
  const trimmed = value.trim();
  const sep = trimmed.includes('T') ? 'T' : ' ';
  const parts = trimmed.split(sep);
  const datePart = parts[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return value;
  if (datePart >= minDateStr) return trimmed;
  return parts.length > 1 ? `${minDateStr}${sep}${parts.slice(1).join(sep)}` : minDateStr;
}

export function formatDisplayDate(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

export function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr || typeof timeStr !== 'string') return 9999;
  const str = timeStr.trim().toLowerCase();

  // If contains a date part (space or T followed by digits), extract time part
  let cleanTime = str;
  if (str.includes('t')) {
    cleanTime = str.split('t')[1];
  } else if (str.includes(' ') && (str.includes('-') || str.includes('/'))) {
    // e.g. "2026-11-27 16:00" or "2026-11-27 09:00 am"
    const parts = str.split(' ');
    cleanTime = parts.slice(1).join(' ');
  }

  const isPM = cleanTime.includes('pm') || cleanTime.includes('p.m.');
  const isAM = cleanTime.includes('am') || cleanTime.includes('a.m.');

  // Strip AM/PM and other non-time characters
  const numericPart = cleanTime.replace(/[^\d:]/g, '').trim();
  if (!numericPart) return 9999;

  const colonParts = numericPart.split(':');
  let hours = parseInt(colonParts[0], 10);
  let minutes = colonParts.length > 1 ? parseInt(colonParts[1], 10) : 0;

  if (isNaN(hours)) return 9999;
  if (isNaN(minutes)) minutes = 0;

  if (isPM) {
    if (hours < 12) hours += 12;
  } else if (isAM) {
    if (hours === 12) hours = 0;
  }

  return hours * 60 + minutes;
}

export function formatTime12Hour(timeStr?: string): string {
  if (!timeStr) return '--:--';
  const totalMins = parseTimeToMinutes(timeStr);
  if (totalMins >= 9999) return timeStr;

  const hours24 = Math.floor(totalMins / 60) % 24;
  const minutes = totalMins % 60;

  const period = hours24 >= 12 ? 'PM' : 'AM';
  let hours12 = hours24 % 12;
  if (hours12 === 0) hours12 = 12;

  return `${String(hours12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
}

export function formatTimeWithBoth(timeStr?: string): string {
  if (!timeStr) return '--:--';
  const totalMins = parseTimeToMinutes(timeStr);
  if (totalMins >= 9999) return timeStr;

  const hours24 = Math.floor(totalMins / 60) % 24;
  const minutes = totalMins % 60;
  const time24 = `${String(hours24).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const time12 = formatTime12Hour(timeStr);

  return `${time12} (${time24})`;
}

export function extractTimePart(dateTimeStr?: string): string {
  if (!dateTimeStr) return '';
  if (dateTimeStr.includes('T')) return dateTimeStr.split('T')[1].slice(0, 5);
  if (dateTimeStr.includes(' ')) {
    const parts = dateTimeStr.split(' ');
    return parts.slice(1).join(' ');
  }
  return dateTimeStr;
}

export function formatTime(timeStr: string): string {
  return formatTime12Hour(timeStr);
}

export function getDaysInMonth(year: number, monthZeroIndexed: number): number {
  return new Date(year, monthZeroIndexed + 1, 0).getDate();
}

export function getMonthWeeks(year: number, monthZeroIndexed: number) {
  const daysInMonth = getDaysInMonth(year, monthZeroIndexed);
  const weeks = [];
  
  // W1 to W5 standard divisions as specified in BRD wireframe:
  // e.g. W1: 1-3, W2: 4-10, W3: 11-17, W4: 18-24, W5: 25-31 (or 25-daysInMonth)
  const ranges = [
    { label: 'W1', start: 1, end: Math.min(3, daysInMonth) },
    { label: 'W2', start: 4, end: Math.min(10, daysInMonth) },
    { label: 'W3', start: 11, end: Math.min(17, daysInMonth) },
    { label: 'W4', start: 18, end: Math.min(24, daysInMonth) },
    { label: 'W5', start: 25, end: daysInMonth }
  ].filter(r => r.start <= daysInMonth);

  const monthNum = monthZeroIndexed + 1;
  const shortYear = String(year).slice(-2);

  return ranges.map(r => ({
    weekLabel: r.label,
    startDay: r.start,
    endDay: r.end,
    displayRange: `${r.start}.${monthNum} - ${r.end}.${monthNum}.${shortYear}`,
    shortRange: `${r.start}.${monthNum} - ${r.end}.${monthNum}`
  }));
}

export function matchesDayType(targetDayType: DayType, filter: DayTypeFilter): boolean {
  if (filter === 'both') return true;
  if (filter === 'workday') return targetDayType === 'workday' || targetDayType === 'partial';
  if (filter === 'holiday') return targetDayType === 'holiday';
  return true;
}

export function isDefaultHolidayDate(dateStr: string): boolean {
  try {
    const parts = dateStr.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const d = new Date(year, month, day);
    const dow = d.getDay();
    if (dow === 0) return true; // All Sundays
    if (dow === 6) {
      const nthSaturday = Math.ceil(day / 7);
      if (nthSaturday === 2 || nthSaturday === 4) return true; // 2nd & 4th Saturdays
    }
  } catch {
    // ignore
  }
  return false;
}

export function resolveDayType(
  dateStr: string,
  dayClassifications: Record<string, DayType>
): DayType {
  if (dayClassifications[dateStr]) {
    return dayClassifications[dateStr];
  }
  if (isDefaultHolidayDate(dateStr)) {
    return 'holiday';
  }
  return 'workday';
}

export function findNextMatchingDate(
  currentDateStr: string,
  filter: DayTypeFilter,
  dayClassifications: Record<string, DayType>,
  maxDaysAhead: number = 30
): string {
  const parts = currentDateStr.split('-');
  const base = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
  
  for (let i = 1; i <= maxDaysAhead; i++) {
    const next = new Date(base);
    next.setDate(base.getDate() + i);
    const nextStr = formatDate(next);
    
    const dayType = resolveDayType(nextStr, dayClassifications);

    if (matchesDayType(dayType, filter)) {
      return nextStr;
    }
  }

  // fallback to tomorrow
  const tomorrow = new Date(base);
  tomorrow.setDate(base.getDate() + 1);
  return formatDate(tomorrow);
}

export function formatMinutesToHours(minutes: number): string {
  const hours = (minutes / 60).toFixed(1);
  return hours.endsWith('.0') ? `${Math.floor(minutes / 60)}h` : `${hours}h`;
}

function resolveOptionalDayType(
  dateStr: string,
  dayTypeOrMap?: DayType | Record<string, DayType>
): DayType {
  if (typeof dayTypeOrMap === 'string') return dayTypeOrMap;
  return resolveDayType(dateStr, dayTypeOrMap || {});
}

function matchesRecurrencePattern(
  anchorDate: string | undefined,
  frequency: 'daily' | 'weekday' | 'holiday' | 'weekly' | 'monthly' | 'yearly',
  targetDate: string,
  dayTypeOrMap?: DayType | Record<string, DayType>
): boolean {
  if (frequency === 'daily') return true;
  if (frequency === 'weekday') {
    return resolveOptionalDayType(targetDate, dayTypeOrMap) !== 'holiday';
  }
  if (frequency === 'holiday') {
    return resolveOptionalDayType(targetDate, dayTypeOrMap) === 'holiday';
  }
  try {
    if (frequency === 'weekly') {
      const targetDay = new Date(targetDate + 'T00:00:00').getDay();
      const anchorDay = new Date((anchorDate || targetDate) + 'T00:00:00').getDay();
      return targetDay === anchorDay;
    }
    if (frequency === 'monthly') {
      const targetDayOfMonth = targetDate.split('-')[2];
      const anchorDayOfMonth = anchorDate ? anchorDate.split('-')[2] : targetDayOfMonth;
      return targetDayOfMonth === anchorDayOfMonth;
    }
    if (frequency === 'yearly') {
      const targetMonthDay = targetDate.slice(5);
      const anchorMonthDay = anchorDate ? anchorDate.slice(5) : targetMonthDay;
      return targetMonthDay === anchorMonthDay;
    }
  } catch {
    return anchorDate === targetDate;
  }
  return false;
}

export function isReminderForDate(
  reminder?: ReminderConfig,
  targetDate?: string,
  dayTypeOrMap?: DayType | Record<string, DayType>
): boolean {
  if (!reminder || !reminder.enabled || !targetDate) return false;
  if (reminder.date && targetDate < reminder.date) return false;
  if (reminder.frequency === 'once') {
    return !reminder.date || reminder.date === targetDate;
  }
  return matchesRecurrencePattern(reminder.date, reminder.frequency, targetDate, dayTypeOrMap);
}

export function isEventForDate(
  event: DayEvent,
  targetDate: string,
  dayTypeOrMap?: DayType | Record<string, DayType>
): boolean {
  if (!event || !targetDate) return false;
  if (!event.repeat || event.repeat === 'none') {
    return !event.date || event.date === targetDate;
  }
  if (event.date && targetDate < event.date) return false;
  return matchesRecurrencePattern(event.date, event.repeat, targetDate, dayTypeOrMap);
}

export function isTaskRepeating(task: Pick<Task, 'repeat' | 'reminder'>): boolean {
  if (task.repeat && task.repeat !== 'none') return true;
  if (task.reminder?.enabled && task.reminder.frequency !== 'once') return true;
  return false;
}

export function isTaskCompletedOnDate(task: Task, dateStr: string): boolean {
  if (isTaskRepeating(task)) {
    return Boolean(task.completedDates?.includes(dateStr));
  }
  return task.status === 'completed';
}

export function isTaskSkippedOnDate(task: Task, dateStr: string): boolean {
  if (isTaskRepeating(task)) {
    return Boolean(task.skippedDates?.includes(dateStr));
  }
  return task.status === 'skipped';
}

export function isTaskScheduledOnDate(
  task: Task,
  dateStr: string,
  dayTypeOrMap?: DayType | Record<string, DayType>
): boolean {
  if (task.isEmptyTimeTask || task.id === 'task-empty-time') return false;
  if (task.status === 'inventory' || task.status === 'archived') return false;
  if (!isDateInEffectiveRange(dateStr, task.effectiveFrom, task.effectiveUntil)) return false;

  const taskSdt = task.sdt || '';
  const taskDate = taskSdt.split(' ')[0] || taskSdt.split('T')[0];

  if (task.repeat && task.repeat !== 'none') {
    const startAnchor = taskDate || task.effectiveFrom;
    if (startAnchor && dateStr < startAnchor) return false;
    return matchesRecurrencePattern(startAnchor, task.repeat, dateStr, dayTypeOrMap);
  }

  if (task.itemType === 'reminder') {
    if (task.reminder?.enabled) {
      return isReminderForDate(task.reminder, dateStr, dayTypeOrMap);
    }
    return !taskDate || taskDate === dateStr;
  }

  // If the task repeats solely via its reminder (no task-level repeat) and sdt was auto-anchored
  // to effectiveFrom/reminder.date, follow the reminder's recurrence instead of pinning that anchor date.
  const hasRepeatingReminder = Boolean(task.reminder?.enabled && task.reminder.frequency !== 'once');
  const anchorDate = task.effectiveFrom || task.reminder?.date;
  if (hasRepeatingReminder && (!anchorDate || taskDate === anchorDate)) {
    return isReminderForDate(task.reminder, dateStr, dayTypeOrMap);
  }

  if (taskDate === dateStr) return true;

  return isReminderForDate(task.reminder, dateStr, dayTypeOrMap);
}

export function getTaskDurationOnDate(
  task: Task,
  dateStr: string,
  dayTypeOrMap?: DayType | Record<string, DayType>
): number {
  const taskSdt = task.sdt || '';
  const taskDate = taskSdt.split(' ')[0] || taskSdt.split('T')[0];
  const isDirectDate = taskDate === dateStr;

  if (isDirectDate || (task.repeat && task.repeat !== 'none')) {
    if (task.estimatedDuration > 0) return task.estimatedDuration;
    if (task.reminder?.enabled && task.reminder.durationMinutes > 0) {
      return task.reminder.durationMinutes;
    }
    return 0;
  }

  if (isReminderForDate(task.reminder, dateStr, dayTypeOrMap)) {
    if (task.reminder?.durationMinutes && task.reminder.durationMinutes > 0) {
      return task.reminder.durationMinutes;
    }
    const anchorDate = task.effectiveFrom || task.reminder?.date;
    if (
      task.estimatedDuration > 0 &&
      (!task.repeat || task.repeat === 'none') &&
      task.reminder?.frequency !== 'once' &&
      (!taskDate || !anchorDate || taskDate === anchorDate)
    ) {
      return task.estimatedDuration;
    }
  }
  return 0;
}

const WEEKLY_CADENCE_DAYS: Record<number, number[]> = {
  1: [5], // Fri
  2: [2, 5], // Tue, Fri
  3: [1, 3, 5], // Mon, Wed, Fri
  4: [1, 2, 4, 5], // Mon, Tue, Thu, Fri
  5: [1, 2, 3, 4, 5], // Mon-Fri
  6: [1, 2, 3, 4, 5, 6], // Mon-Sat
  7: [0, 1, 2, 3, 4, 5, 6]
};

export function isRoutineScheduledOnDate(
  routine: Routine,
  dateStr: string,
  dayType: DayType
): boolean {
  if (!isDateInEffectiveRange(dateStr, routine.effectiveFrom, routine.effectiveUntil)) return false;
  if (routine.startDate && dateStr < routine.startDate) return false;
  if (!matchesDayType(dayType, routine.dayTypeTag)) return false;

  const freq = (routine.frequency || 'daily').trim().toLowerCase();
  const anchorDate = routine.startDate || routine.effectiveFrom;

  if (freq === 'daily' || freq === 'every day') {
    return true;
  }
  if (freq === 'weekly') {
    return matchesRecurrencePattern(anchorDate, 'weekly', dateStr);
  }
  if (freq === 'monthly') {
    return matchesRecurrencePattern(anchorDate, 'monthly', dateStr);
  }
  if (freq === 'yearly' || freq === 'annually') {
    return matchesRecurrencePattern(anchorDate, 'yearly', dateStr);
  }

  // Handle legacy "N/week" cadences (e.g. "6/week", "3/week", "1/week")
  const perWeekMatch = freq.match(/^(\d+)\s*\/\s*week$/);
  if (perWeekMatch) {
    const count = Math.min(7, Math.max(1, parseInt(perWeekMatch[1], 10)));
    const dow = new Date(dateStr + 'T00:00:00').getDay();
    return (WEEKLY_CADENCE_DAYS[count] || WEEKLY_CADENCE_DAYS[7]).includes(dow);
  }

  return true;
}

export function isRoutineCompletedOnDate(routine: Routine, dateStr: string): boolean {
  return Boolean(routine.completedDates?.includes(dateStr));
}

/**
 * Splits `targetHours` evenly across `targetTasks` into integer minute durations,
 * distributing any remainder minutes across the earliest tasks so total minutes match.
 */
export function splitEffortIntoTaskDurations(targetHours: number, targetTasks: number): number[] {
  if (targetHours <= 0 || targetTasks <= 0) return [];
  const totalMinutes = Math.round(targetHours * 60);
  const count = Math.floor(targetTasks);
  if (count <= 0) return [];
  const base = Math.floor(totalMinutes / count);
  const remainder = totalMinutes % count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}

/**
 * Computes "YYYY-MM-DD HH:mm" end datetime given a start datetime and duration in minutes.
 */
export function computeEndDateTime(sdt: string, durationMinutes: number): string {
  const clean = sdt.trim();
  const [datePart, timePart = '10:00'] = clean.split(/[ T]/);
  const [hh, mm] = timePart.split(':').map(n => parseInt(n, 10) || 0);
  const totalStart = hh * 60 + mm;
  const totalEnd = Math.min(23 * 60 + 59, totalStart + Math.max(0, durationMinutes));
  const endH = String(Math.floor(totalEnd / 60)).padStart(2, '0');
  const endM = String(totalEnd % 60).padStart(2, '0');
  return `${datePart} ${endH}:${endM}`;
}

export function toDateTimeLocalValue(value?: string): string {
  if (!value || !value.trim()) return '';
  const trimmed = value.trim();
  const [datePart, timePart = '10:00'] = trimmed.split(/[ T]/);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return '';
  const totalMins = parseTimeToMinutes(timePart);
  const hh = totalMins < 9999 ? String(Math.floor(totalMins / 60) % 24).padStart(2, '0') : '10';
  const mm = totalMins < 9999 ? String(totalMins % 60).padStart(2, '0') : '00';
  return `${datePart}T${hh}:${mm}`;
}

export function fromDateTimeLocalValue(value: string): string {
  if (!value || !value.trim()) return '';
  return value.trim().replace('T', ' ').slice(0, 16);
}

export function toTimeInputValue(value?: string): string {
  if (!value || !value.trim()) return '';
  const totalMins = parseTimeToMinutes(value);
  if (totalMins >= 9999) return '';
  const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Returns a task's scheduled time-of-day in minutes (0..1439) for chronological queue sorting,
 * falling back to its enabled reminder time, or 9999 if unscheduled.
 */
export function getTaskScheduleMinutes(task: Pick<Task, 'sdt' | 'reminder'>): number {
  const sdtTime = extractTimePart(task.sdt);
  if (sdtTime) {
    const mins = parseTimeToMinutes(sdtTime);
    if (mins < 9999) return mins;
  }
  if (task.reminder?.enabled && task.reminder.time) {
    const remMins = parseTimeToMinutes(task.reminder.time);
    if (remMins < 9999) return remMins;
  }
  return 9999;
}

/**
 * Sorts queued tasks chronologically by scheduled time by default, while keeping the
 * persistent Empty Time fallback task last and preserving manual Up/Down order when pinned.
 */
export function compareQueueTasks(a: Task, b: Task): number {
  if (a.isEmptyTimeTask && !b.isEmptyTimeTask) return 1;
  if (!a.isEmptyTimeTask && b.isEmptyTimeTask) return -1;
  if (a.manualOrderPinned && b.manualOrderPinned) {
    return a.order - b.order;
  }
  const timeDiff = getTaskScheduleMinutes(a) - getTaskScheduleMinutes(b);
  if (timeDiff !== 0) return timeDiff;
  return a.order - b.order;
}

/**
 * Sums all completed Play/Pause legs plus any currently active leg up to `referenceMs`.
 */
export function getTaskLegsTotalMinutes(
  task: Pick<Task, 'timeLegs' | 'activeLegStartedAt'>,
  referenceMs: number = Date.now()
): number {
  const completedSum = (task.timeLegs || []).reduce((sum, leg) => sum + (leg.minutes || 0), 0);
  if (!task.activeLegStartedAt) return completedSum;
  const startMs = new Date(task.activeLegStartedAt).getTime();
  if (Number.isNaN(startMs)) return completedSum;
  const openMins = Math.max(0, Math.round((referenceMs - startMs) / 60000));
  return completedSum + openMins;
}
