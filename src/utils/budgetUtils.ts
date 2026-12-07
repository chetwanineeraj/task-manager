import { DayEvent, DayType, Goal, Routine, Task } from '../types';
import {
  getDaysInMonth,
  getTaskDurationOnDate,
  getTodayDateStr,
  isDateInEffectiveRange,
  isEventForDate,
  isRoutineScheduledOnDate,
  isTaskScheduledOnDate,
  isTaskSkippedOnDate,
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
    const activeTasks = tasks.filter(t => t.status !== 'archived');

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

    // 4. Optional Task Inventory allocation for goals that opted into counting inventory in this month's budget
    if (includeInventory) {
      const selectedMonthKey = `${year}-${monthStr}`;
      const defaultMonthKey = getTodayDateStr().slice(0, 7);
      const inventoryTasks = tasks.filter(
        t => !t.isPastSnapshot && t.status === 'inventory' && t.estimatedDuration > 0
      );

      for (const t of inventoryTasks) {
        if (!t.goalId) continue;
        const targetGoal = goalMap.get(t.goalId);
        if (!targetGoal || !targetGoal.goal.countInventoryInBudget) continue;

        const goalBudgetMonth = targetGoal.goal.inventoryBudgetMonth || defaultMonthKey;
        if (goalBudgetMonth !== selectedMonthKey) continue;

        targetGoal.inventoryMinutes += t.estimatedDuration;
        targetGoal.totalMinutes += t.estimatedDuration;
        targetGoal.inventoryCount += 1;
      }
    }
  }

  const goalAllocations = Array.from(goalMap.values());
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
