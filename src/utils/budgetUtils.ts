import { DayEvent, DayType, Goal, Routine, Task } from '../types';
import {
  extractTimePart,
  getDaysInMonth,
  getTaskDurationOnDate,
  getTodayDateStr,
  isDateInEffectiveRange,
  isEventForDate,
  isReminderForDate,
  isRoutineScheduledOnDate,
  isTaskScheduledOnDate,
  isTaskSkippedOnDate,
  parseTimeToMinutes,
  resolveDayType
} from './dateUtils';

export interface GoalCalendarAllocation {
  goal: Goal;
  taskMinutes: number;
  routineMinutes: number;
  inventoryMinutes: number;
  totalMinutes: number;
  taskOccurrences: number;
  routineOccurrences: number;
  inventoryCount: number;
}

export interface OtherCalendarAllocation {
  taskMinutes: number;
  routineMinutes: number;
  eventMinutes: number;
  totalMinutes: number;
  taskOccurrences: number;
  routineOccurrences: number;
  eventOccurrences: number;
}

export interface CalendarBudgetSlice {
  year: number;
  monthZeroIndexed: number;
  startDay: number;
  endDay: number;
  daysCount: number;
  totalCapacityMinutes: number;
  totalAllocatedMinutes: number;
  unallocatedMinutes: number;
  goalAllocations: GoalCalendarAllocation[];
  otherAllocation: OtherCalendarAllocation;
}

export type MonthRelativeStatus = 'past' | 'current' | 'future';

export interface MonthBudgetPartitions {
  status: MonthRelativeStatus;
  daysInMonth: number;
  currentDay: number | null;
  passedRange: { startDay: number; endDay: number } | null;
  remainingRange: { startDay: number; endDay: number } | null;
}

/**
 * Enumerates YYYY-MM keys inclusively from `fromMonth` to `toMonth`.
 */
export function enumerateMonthKeys(fromMonth: string, toMonth: string): string[] {
  const matchFrom = /^(\d{4})-(\d{2})$/.exec(fromMonth.trim());
  const matchTo = /^(\d{4})-(\d{2})$/.exec(toMonth.trim());
  if (!matchFrom && !matchTo) return [];
  const startY = parseInt((matchFrom || matchTo)![1], 10);
  const startM = parseInt((matchFrom || matchTo)![2], 10);
  const endY = parseInt((matchTo || matchFrom)![1], 10);
  const endM = parseInt((matchTo || matchFrom)![2], 10);

  let startTotal = startY * 12 + (startM - 1);
  let endTotal = endY * 12 + (endM - 1);
  if (endTotal < startTotal) {
    endTotal = startTotal;
  }
  const months: string[] = [];
  const limit = Math.min(endTotal, startTotal + 119);
  for (let idx = startTotal; idx <= limit; idx++) {
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    months.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return months;
}

/**
 * Formats a minute count cleanly for display (e.g. "12h 30m", "45m", "0m").
 */
export function formatMinutesDuration(minutes: number): string {
  const sign = minutes < 0 ? '-' : '';
  const abs = Math.round(Math.abs(minutes));
  const hrs = Math.floor(abs / 60);
  const mins = abs % 60;

  if (hrs === 0) return `${sign}${mins}m`;
  if (mins === 0) return `${sign}${hrs}h`;
  return `${sign}${hrs}h ${mins}m`;
}

/**
 * Formats minutes as decimal hours (e.g. "12.5 hrs", "0.0 hrs").
 */
export function formatMinutesAsHours(minutes: number): string {
  return `${(minutes / 60).toFixed(1)} hrs`;
}

/**
 * Computes total scheduled minutes allocated on a single calendar date across tasks, routines, and day events.
 */
export function getDateAllocatedMinutes(
  dateStr: string,
  dayType: DayType,
  tasks: Task[],
  routines: Routine[],
  dayEvents: DayEvent[]
): number {
  let total = 0;

  for (const task of tasks) {
    if (task.isPastSnapshot || task.isEmptyTimeTask || task.status === 'archived') continue;
    // Skip tasks pushed from Events/Routines so the original Event/Routine isn't double-counted
    if (task.sourceEventId || task.sourceRoutineId) continue;
    if (isTaskSkippedOnDate(task, dateStr)) continue;
    if (!isTaskScheduledOnDate(task, dateStr, dayType)) continue;
    total += getTaskDurationOnDate(task, dateStr, dayType);
  }

  for (const routine of routines) {
    if (routine.isPastSnapshot || routine.defaultDuration <= 0) continue;
    if (!isRoutineScheduledOnDate(routine, dateStr, dayType)) continue;
    total += routine.defaultDuration;
  }

  for (const evt of dayEvents) {
    if (evt.isPastSnapshot || evt.duration <= 0) continue;
    if (!isDateInEffectiveRange(dateStr, evt.effectiveFrom, evt.effectiveUntil)) continue;
    if (!isEventForDate(evt, dateStr, dayType)) continue;
    total += evt.duration;
  }

  return total;
}

/**
 * Determines whether the selected month is past, current, or future relative to `referenceDate`,
 * and returns day ranges for Already Passed (including today) and Remaining Days (excluding today).
 */
export function getMonthBudgetPartitions(
  year: number,
  monthZeroIndexed: number,
  referenceDate: Date = new Date()
): MonthBudgetPartitions {
  const daysInMonth = getDaysInMonth(year, monthZeroIndexed);
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();
  const refDay = referenceDate.getDate();

  if (year < refYear || (year === refYear && monthZeroIndexed < refMonth)) {
    return {
      status: 'past',
      daysInMonth,
      currentDay: null,
      passedRange: { startDay: 1, endDay: daysInMonth },
      remainingRange: null
    };
  }

  if (year > refYear || (year === refYear && monthZeroIndexed > refMonth)) {
    return {
      status: 'future',
      daysInMonth,
      currentDay: null,
      passedRange: null,
      remainingRange: { startDay: 1, endDay: daysInMonth }
    };
  }

  const clampedDay = Math.min(Math.max(1, refDay), daysInMonth);
  return {
    status: 'current',
    daysInMonth,
    currentDay: clampedDay,
    passedRange: { startDay: 1, endDay: clampedDay },
    remainingRange: { startDay: clampedDay + 1, endDay: daysInMonth }
  };
}

/**
 * Computes calendar time allocation for a specific day range [startDay..endDay] within a month
 * strictly from items present on the calendar:
 * - Tasks (pending, in_progress, completed) with positive duration
 * - Routines matching each day's DayType with positive defaultDuration
 * - Day events with positive duration (grouped under Other)
 */
export function calculateCalendarBudgetForRange(params: {
  year: number;
  monthZeroIndexed: number;
  startDay: number;
  endDay: number;
  goals: Goal[];
  tasks: Task[];
  routines: Routine[];
  dayEvents: DayEvent[];
  dayClassifications: Record<string, DayType>;
  includeInventory?: boolean;
  mode?: 'all' | 'shadow_only';
}): CalendarBudgetSlice {
  const {
    year,
    monthZeroIndexed,
    startDay,
    endDay,
    goals,
    tasks,
    routines,
    dayEvents,
    dayClassifications,
    includeInventory = false,
    mode = 'all'
  } = params;
  const shadowOnly = mode === 'shadow_only';

  const daysInMonth = getDaysInMonth(year, monthZeroIndexed);
  const clampedStart = Math.max(1, startDay);
  const clampedEnd = Math.min(daysInMonth, endDay);
  const daysCount = clampedEnd >= clampedStart ? clampedEnd - clampedStart + 1 : 0;
  const totalCapacityMinutes = daysCount * 24 * 60;

  const goalMap = new Map<string, GoalCalendarAllocation>();
  goals.forEach(goal => {
    if (shadowOnly && !goal.isShadow) return;
    goalMap.set(goal.id, {
      goal,
      taskMinutes: 0,
      routineMinutes: 0,
      inventoryMinutes: 0,
      totalMinutes: 0,
      taskOccurrences: 0,
      routineOccurrences: 0,
      inventoryCount: 0
    });
  });

  const otherAllocation: OtherCalendarAllocation = {
    taskMinutes: 0,
    routineMinutes: 0,
    eventMinutes: 0,
    totalMinutes: 0,
    taskOccurrences: 0,
    routineOccurrences: 0,
    eventOccurrences: 0
  };

  if (daysCount > 0) {
    const monthStr = String(monthZeroIndexed + 1).padStart(2, '0');
    const activeTasks = tasks.filter(
      t =>
        t.status !== 'archived' &&
        !t.isEmptyTimeTask &&
        !t.sourceEventId &&
        !t.sourceRoutineId
    );

    for (let day = clampedStart; day <= clampedEnd; day++) {
      const dateStr = `${year}-${monthStr}-${String(day).padStart(2, '0')}`;
      const dayType = resolveDayType(dateStr, dayClassifications);

      // 1. Tasks scheduled on this calendar date (including repeating tasks & reminders with positive duration)
      for (const task of activeTasks) {
        if (isTaskSkippedOnDate(task, dateStr)) continue;
        if (!isTaskScheduledOnDate(task, dateStr, dayType)) continue;

        const targetGoal = task.goalId ? goalMap.get(task.goalId) : undefined;
        const rawGoal = task.goalId ? goals.find(g => g.id === task.goalId) : undefined;
        const isShadowTask = Boolean(task.isShadow || rawGoal?.isShadow);
        if (shadowOnly && !isShadowTask) continue;

        const durationMinutes = getTaskDurationOnDate(task, dateStr, dayType);
        if (durationMinutes <= 0) continue;

        if (targetGoal) {
          targetGoal.taskMinutes += durationMinutes;
          targetGoal.totalMinutes += durationMinutes;
          targetGoal.taskOccurrences += 1;
        } else {
          otherAllocation.taskMinutes += durationMinutes;
          otherAllocation.totalMinutes += durationMinutes;
          otherAllocation.taskOccurrences += 1;
        }
      }

      // 2. Routines matching this day's classification & frequency (exact match with VisualCalendarView)
      for (const routine of routines) {
        if (routine.defaultDuration <= 0) continue;
        if (!isRoutineScheduledOnDate(routine, dateStr, dayType)) continue;

        const targetGoal = routine.goalId ? goalMap.get(routine.goalId) : undefined;
        const isShadowRoutine = Boolean(routine.isShadow || targetGoal?.goal.isShadow);
        if (shadowOnly && !isShadowRoutine) continue;

        if (targetGoal) {
          targetGoal.routineMinutes += routine.defaultDuration;
          targetGoal.totalMinutes += routine.defaultDuration;
          targetGoal.routineOccurrences += 1;
        } else {
          otherAllocation.routineMinutes += routine.defaultDuration;
          otherAllocation.totalMinutes += routine.defaultDuration;
          otherAllocation.routineOccurrences += 1;
        }
      }

      // 3. Day events scheduled or recurring on this date
      for (const evt of dayEvents) {
        if (!isDateInEffectiveRange(dateStr, evt.effectiveFrom, evt.effectiveUntil)) continue;
        if (evt.duration <= 0) continue;
        if (!isEventForDate(evt, dateStr, dayType)) continue;
        if (shadowOnly && !evt.isShadow) continue;

        otherAllocation.eventMinutes += evt.duration;
        otherAllocation.totalMinutes += evt.duration;
        otherAllocation.eventOccurrences += 1;
      }
    }

    // 4. Optional Task Inventory allocation for goals that opted into counting inventory across a month range
    if (includeInventory) {
      const selectedMonthKey = `${year}-${monthStr}`;
      const defaultMonthKey = getTodayDateStr().slice(0, 7);
      const inventoryByGoal = new Map<string, Task[]>();

      tasks
        .filter(t => !t.isPastSnapshot && t.status === 'inventory' && t.estimatedDuration > 0 && t.goalId)
        .sort((a, b) => a.order - b.order)
        .forEach(t => {
          const list = inventoryByGoal.get(t.goalId!) || [];
          list.push(t);
          inventoryByGoal.set(t.goalId!, list);
        });

      for (const [goalId, goalInventory] of inventoryByGoal.entries()) {
        const targetGoal = goalMap.get(goalId);
        if (!targetGoal || !targetGoal.goal.countInventoryInBudget) continue;

        const fromMonth =
          targetGoal.goal.inventoryBudgetFromMonth ||
          targetGoal.goal.inventoryBudgetMonth ||
          defaultMonthKey;
        const toMonth =
          targetGoal.goal.inventoryBudgetToMonth ||
          targetGoal.goal.inventoryBudgetMonth ||
          fromMonth;
        const monthsRange = enumerateMonthKeys(fromMonth, toMonth);
        const monthIndex = monthsRange.indexOf(selectedMonthKey);
        if (monthIndex === -1 || monthsRange.length === 0) continue;

        const totalTasks = goalInventory.length;
        const totalMonths = monthsRange.length;
        const baseCount = Math.floor(totalTasks / totalMonths);
        const remainder = totalTasks % totalMonths;
        const countForMonth = baseCount + (monthIndex < remainder ? 1 : 0);
        const startIdx = monthIndex * baseCount + Math.min(monthIndex, remainder);
        const allocatedSlice = goalInventory.slice(startIdx, startIdx + countForMonth);

        for (const t of allocatedSlice) {
          targetGoal.inventoryMinutes += t.estimatedDuration;
          targetGoal.totalMinutes += t.estimatedDuration;
          targetGoal.inventoryCount += 1;
        }
      }
    }
  }

  // Hide 0-minute goal rows (including empty archived goals) from the Budget view
  const goalAllocations = Array.from(goalMap.values()).filter(g => g.totalMinutes > 0);
  const totalGoalMinutes = goalAllocations.reduce((sum, g) => sum + g.totalMinutes, 0);
  const totalAllocatedMinutes = totalGoalMinutes + otherAllocation.totalMinutes;
  const unallocatedMinutes = totalCapacityMinutes - totalAllocatedMinutes;

  return {
    year,
    monthZeroIndexed,
    startDay: clampedStart,
    endDay: clampedEnd,
    daysCount,
    totalCapacityMinutes,
    totalAllocatedMinutes,
    unallocatedMinutes,
    goalAllocations,
    otherAllocation
  };
}

export interface ShadowBudgetSummary {
  shadowCapacityMinutes: number;
  shadowTaskMinutes: number;
  shadowRoutineMinutes: number;
  shadowEventMinutes: number;
  overlappingRegularMinutes: number;
  regularOverflowMinutes: number;
  shadowAllocatedMinutes: number;
  shadowAvailableMinutes: number;
}

type TimeInterval = [number, number];

function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged: TimeInterval[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], curr[1]);
    } else {
      merged.push([curr[0], curr[1]]);
    }
  }
  return merged;
}

function sumOverlapMinutes(aList: TimeInterval[], bList: TimeInterval[]): number {
  const a = mergeIntervals(aList);
  const b = mergeIntervals(bList);
  let i = 0;
  let j = 0;
  let total = 0;
  while (i < a.length && j < b.length) {
    const start = Math.max(a[i][0], b[j][0]);
    const end = Math.min(a[i][1], b[j][1]);
    if (end > start) total += end - start;
    if (a[i][1] < b[j][1]) i++;
    else j++;
  }
  return total;
}

export function calculateShadowBudgetForRange(params: {
  year: number;
  monthZeroIndexed: number;
  startDay: number;
  endDay: number;
  goals: Goal[];
  tasks: Task[];
  routines: Routine[];
  dayEvents: DayEvent[];
  dayClassifications: Record<string, DayType>;
  regularTotalCapacityMinutes: number;
  regularTotalAllocatedMinutes: number;
  includeOverflow: boolean;
}): ShadowBudgetSummary {
  const {
    year,
    monthZeroIndexed,
    startDay,
    endDay,
    goals,
    tasks,
    routines,
    dayEvents,
    dayClassifications,
    regularTotalCapacityMinutes,
    regularTotalAllocatedMinutes,
    includeOverflow
  } = params;

  const daysInMonth = getDaysInMonth(year, monthZeroIndexed);
  const clampedStart = Math.max(1, startDay);
  const clampedEnd = Math.min(daysInMonth, endDay);

  let shadowTaskMinutes = 0;
  let shadowRoutineMinutes = 0;
  let shadowEventMinutes = 0;
  let overlappingRegularMinutes = 0;

  if (clampedEnd >= clampedStart) {
    const monthStr = String(monthZeroIndexed + 1).padStart(2, '0');
    const activeTasks = tasks.filter(
      t =>
        t.status !== 'archived' &&
        !t.isEmptyTimeTask &&
        !t.sourceEventId &&
        !t.sourceRoutineId
    );

    for (let day = clampedStart; day <= clampedEnd; day++) {
      const dateStr = `${year}-${monthStr}-${String(day).padStart(2, '0')}`;
      const dayType = resolveDayType(dateStr, dayClassifications);
      const shadowIntervals: TimeInterval[] = [];
      const regularIntervals: TimeInterval[] = [];

      for (const task of activeTasks) {
        if (isTaskSkippedOnDate(task, dateStr)) continue;
        if (!isTaskScheduledOnDate(task, dateStr, dayType)) continue;
        const duration = getTaskDurationOnDate(task, dateStr, dayType);
        if (duration <= 0) continue;

        const goal = task.goalId ? goals.find(g => g.id === task.goalId) : undefined;
        const isShadow = Boolean(task.isShadow || goal?.isShadow);
        const remMatch = isReminderForDate(task.reminder, dateStr, dayType);
        const timeStr = (remMatch && task.reminder?.time) || extractTimePart(task.sdt) || '10:00';
        const parsedStart = parseTimeToMinutes(timeStr);
        const startMin = parsedStart < 9999 ? Math.max(0, Math.min(1439, parsedStart)) : 600;
        const endMin = Math.min(1440, startMin + duration);

        if (isShadow) {
          shadowTaskMinutes += duration;
          shadowIntervals.push([startMin, endMin]);
        } else {
          regularIntervals.push([startMin, endMin]);
        }
      }

      for (const routine of routines) {
        if (routine.defaultDuration <= 0) continue;
        if (!isRoutineScheduledOnDate(routine, dateStr, dayType)) continue;

        const goal = routine.goalId ? goals.find(g => g.id === routine.goalId) : undefined;
        const isShadow = Boolean(routine.isShadow || goal?.isShadow);
        const parsedStart = parseTimeToMinutes(routine.time || '07:00');
        const startMin = parsedStart < 9999 ? Math.max(0, Math.min(1439, parsedStart)) : 420;
        const endMin = Math.min(1440, startMin + routine.defaultDuration);

        if (isShadow) {
          shadowRoutineMinutes += routine.defaultDuration;
          shadowIntervals.push([startMin, endMin]);
        } else {
          regularIntervals.push([startMin, endMin]);
        }
      }

      for (const evt of dayEvents) {
        if (!isDateInEffectiveRange(dateStr, evt.effectiveFrom, evt.effectiveUntil)) continue;
        if (evt.duration <= 0) continue;
        if (!isEventForDate(evt, dateStr, dayType)) continue;

        const parsedStart = parseTimeToMinutes(evt.time || '09:00');
        const startMin = parsedStart < 9999 ? Math.max(0, Math.min(1439, parsedStart)) : 540;
        const endMin = Math.min(1440, startMin + evt.duration);

        if (evt.isShadow) {
          shadowEventMinutes += evt.duration;
          shadowIntervals.push([startMin, endMin]);
        } else {
          regularIntervals.push([startMin, endMin]);
        }
      }

      if (shadowIntervals.length > 0 && regularIntervals.length > 0) {
        overlappingRegularMinutes += sumOverlapMinutes(shadowIntervals, regularIntervals);
      }
    }
  }

  const shadowCapacityMinutes = shadowTaskMinutes + shadowRoutineMinutes + shadowEventMinutes;
  // Avoid double-counting overlapping regular time as overflow too
  const regularOverflowMinutes = includeOverflow
    ? Math.max(0, (regularTotalAllocatedMinutes - overlappingRegularMinutes) - regularTotalCapacityMinutes)
    : 0;
  const shadowAllocatedMinutes = overlappingRegularMinutes + regularOverflowMinutes;
  const shadowAvailableMinutes = shadowCapacityMinutes - shadowAllocatedMinutes;

  return {
    shadowCapacityMinutes,
    shadowTaskMinutes,
    shadowRoutineMinutes,
    shadowEventMinutes,
    overlappingRegularMinutes,
    regularOverflowMinutes,
    shadowAllocatedMinutes,
    shadowAvailableMinutes
  };
}
