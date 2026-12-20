import React, { useEffect, useMemo, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import {
  calculateCalendarBudgetForRange,
  calculateShadowBudgetForRange,
  CalendarBudgetSlice,
  formatMinutesAsHours,
  formatMinutesDuration,
  getMonthBudgetPartitions,
  ShadowBudgetSummary
} from '../../utils/budgetUtils';
import {
  PieChart,
  Plus,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock,
  CheckSquare,
  Repeat,
  Info,
  History,
  Hourglass
} from 'lucide-react';

interface FutureMonthBudgetViewProps {
  onOpenAddTask: () => void;
  onOpenAddRoutine: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const SHORT_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

function formatRangeLabel(monthIdx: number, startDay: number, endDay: number, daysCount: number): string {
  if (daysCount <= 0) return '0 days left';
  const m = SHORT_MONTH_NAMES[monthIdx];
  return startDay === endDay
    ? `${m} ${startDay} · 1 day`
    : `${m} ${startDay}–${endDay} · ${daysCount} days`;
}

export const FutureMonthBudgetView: React.FC<FutureMonthBudgetViewProps> = ({
  onOpenAddTask,
  onOpenAddRoutine
}) => {
  const { goals, tasks, routines, dayEvents, dayClassifications } = usePlanner();

  // Live current date (auto-refreshes on midnight & window focus)
  const [today, setToday] = useState<Date>(() => new Date());

  useEffect(() => {
    const syncToday = () => {
      const now = new Date();
      setToday(prev =>
        prev.getFullYear() === now.getFullYear() &&
        prev.getMonth() === now.getMonth() &&
        prev.getDate() === now.getDate()
          ? prev
          : now
      );
    };

    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1
      );
      return window.setTimeout(() => {
        syncToday();
      }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
    };

    const timerId = scheduleMidnightRefresh();
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', syncToday);

    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', syncToday);
    };
  }, [today]);

  // Month & Year selection (defaults to live current month)
  const [selectedYear, setSelectedYear] = useState<number>(() => today.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => today.getMonth());
  const [currentMonthTab, setCurrentMonthTab] = useState<'remaining' | 'passed'>('remaining');

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear(y => y - 1);
    } else {
      setSelectedMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear(y => y + 1);
    } else {
      setSelectedMonth(m => m + 1);
    }
  };

  const handleGoToCurrentMonth = () => {
    setSelectedYear(today.getFullYear());
    setSelectedMonth(today.getMonth());
  };

  const partitions = useMemo(
    () => getMonthBudgetPartitions(selectedYear, selectedMonth, today),
    [selectedYear, selectedMonth, today]
  );

  const passedSlice = useMemo<CalendarBudgetSlice | null>(() => {
    if (!partitions.passedRange) return null;
    return calculateCalendarBudgetForRange({
      year: selectedYear,
      monthZeroIndexed: selectedMonth,
      startDay: partitions.passedRange.startDay,
      endDay: partitions.passedRange.endDay,
      goals,
      tasks,
      routines,
      dayEvents,
      dayClassifications
    });
  }, [
    partitions.passedRange,
    selectedYear,
    selectedMonth,
    goals,
    tasks,
    routines,
    dayEvents,
    dayClassifications
  ]);

  const remainingSlice = useMemo<CalendarBudgetSlice | null>(() => {
    if (!partitions.remainingRange) return null;
    return calculateCalendarBudgetForRange({
      year: selectedYear,
      monthZeroIndexed: selectedMonth,
      startDay: partitions.remainingRange.startDay,
      endDay: partitions.remainingRange.endDay,
      goals,
      tasks,
      routines,
      dayEvents,
      dayClassifications,
      includeInventory: true
    });
  }, [
    partitions.remainingRange,
    selectedYear,
    selectedMonth,
    goals,
    tasks,
    routines,
    dayEvents,
    dayClassifications
  ]);

  // Determine active mode and data slice based on month status & current-month toggle tab
  const activeMode: 'remaining' | 'passed' =
    partitions.status === 'past'
      ? 'passed'
      : partitions.status === 'future'
      ? 'remaining'
      : currentMonthTab;

  const activeSlice: CalendarBudgetSlice =
    (activeMode === 'passed' ? passedSlice : remainingSlice) ||
    passedSlice ||
    remainingSlice!;

  const shadowBudget = useMemo<ShadowBudgetSummary>(() => {
    return calculateShadowBudgetForRange({
      year: selectedYear,
      monthZeroIndexed: selectedMonth,
      startDay: activeSlice.startDay,
      endDay: activeSlice.endDay,
      goals,
      tasks,
      routines,
      dayEvents,
      dayClassifications,
      regularTotalCapacityMinutes: activeSlice.totalCapacityMinutes,
      regularTotalAllocatedMinutes: activeSlice.totalAllocatedMinutes,
      includeOverflow: activeMode === 'remaining'
    });
  }, [
    selectedYear,
    selectedMonth,
    activeSlice.startDay,
    activeSlice.endDay,
    activeSlice.totalCapacityMinutes,
    activeSlice.totalAllocatedMinutes,
    goals,
    tasks,
    routines,
    dayEvents,
    dayClassifications,
    activeMode
  ]);

  const isDeficit = activeSlice.unallocatedMinutes < 0;
  const allocatedPct =
    activeSlice.totalCapacityMinutes > 0
      ? Math.round((activeSlice.totalAllocatedMinutes / activeSlice.totalCapacityMinutes) * 1000) / 10
      : 0;
  const unallocatedPct =
    activeSlice.totalCapacityMinutes > 0
      ? Math.max(0, Math.round((100 - allocatedPct) * 10) / 10)
      : 0;

  const activeRangeText = formatRangeLabel(
    selectedMonth,
    activeSlice.startDay,
    activeSlice.endDay,
    activeSlice.daysCount
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-5xl mx-auto w-full font-sans">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center space-x-2">
            <PieChart className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Monthly Calendar Time Budget
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                partitions.status === 'current'
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : partitions.status === 'past'
                  ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              }`}
            >
              {partitions.status === 'current'
                ? 'Current Month'
                : partitions.status === 'past'
                ? 'Past Month'
                : 'Future Month'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Live rollup of time allocated to each Goal &amp; Other on the Calendar for{' '}
            <strong>
              {MONTH_NAMES[selectedMonth]} {selectedYear}
            </strong>
          </p>
        </div>

        {/* Month & Year Stepper */}
        <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm text-xs">
          <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              onClick={handlePrevMonth}
              className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleGoToCurrentMonth}
              className="px-2 py-0.5 rounded font-bold text-[11px] hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400"
              title="Jump to Current Month"
            >
              Today ({SHORT_MONTH_NAMES[today.getMonth()]} {today.getDate()})
            </button>
            <button
              onClick={handleNextMonth}
              className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <select
            value={selectedMonth}
            onChange={e => setSelectedMonth(parseInt(e.target.value, 10))}
            className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold cursor-pointer"
          >
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={e => setSelectedYear(parseInt(e.target.value, 10))}
            className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold font-mono cursor-pointer"
          >
            {[2025, 2026, 2027, 2028, 2029, 2030].map(y => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Current Month Split Toggle Tabs (Remaining Days vs Already Passed) */}
      {partitions.status === 'current' && passedSlice && remainingSlice && (
        <div className="mb-6 bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row gap-2">
          <button
            onClick={() => setCurrentMonthTab('remaining')}
            className={`flex-1 flex items-center justify-between px-4 py-3 rounded-lg border text-left transition-all ${
              currentMonthTab === 'remaining'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700 shadow-sm'
                : 'bg-slate-50/70 dark:bg-slate-800/40 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              <Hourglass
                className={`w-4 h-4 ${
                  currentMonthTab === 'remaining' ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              <div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Remaining Days (Excl. Today)
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {formatRangeLabel(
                    selectedMonth,
                    remainingSlice.startDay,
                    remainingSlice.endDay,
                    remainingSlice.daysCount
                  )}
                </div>
              </div>
            </div>
            <div className="text-right font-mono">
              <div
                className={`text-xs font-extrabold ${
                  remainingSlice.unallocatedMinutes < 0
                    ? 'text-rose-600'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatMinutesDuration(remainingSlice.unallocatedMinutes)} free
              </div>
              <div className="text-[10px] text-slate-400">
                of {formatMinutesAsHours(remainingSlice.totalCapacityMinutes)}
              </div>
            </div>
          </button>

          <button
            onClick={() => setCurrentMonthTab('passed')}
            className={`flex-1 flex items-center justify-between px-4 py-3 rounded-lg border text-left transition-all ${
              currentMonthTab === 'passed'
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700 shadow-sm'
                : 'bg-slate-50/70 dark:bg-slate-800/40 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              <History
                className={`w-4 h-4 ${
                  currentMonthTab === 'passed' ? 'text-amber-600' : 'text-slate-400'
                }`}
              />
              <div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Already Passed (Incl. Today)
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {formatRangeLabel(
                    selectedMonth,
                    passedSlice.startDay,
                    passedSlice.endDay,
                    passedSlice.daysCount
                  )}
                </div>
              </div>
            </div>
            <div className="text-right font-mono">
              <div className="text-xs font-extrabold text-amber-700 dark:text-amber-400">
                {formatMinutesDuration(passedSlice.totalAllocatedMinutes)} allocated
              </div>
              <div className="text-[10px] text-slate-400">
                {formatMinutesDuration(passedSlice.unallocatedMinutes)} unallocated
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Capacity Deficit Alert */}
      {isDeficit && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500 text-rose-900 dark:text-rose-200 flex items-start space-x-3 shadow-md">
          <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-extrabold text-sm uppercase tracking-wide">
              Capacity Deficit Alert: Over-Allocated ({activeRangeText})
            </h4>
            <p className="text-xs mt-1">
              Scheduled Tasks, Routines, and Events ({formatMinutesAsHours(activeSlice.totalAllocatedMinutes)}) exceed{' '}
              capacity for {activeRangeText} ({formatMinutesAsHours(activeSlice.totalCapacityMinutes)}) by{' '}
              <strong className="underline font-bold">
                {formatMinutesDuration(Math.abs(activeSlice.unallocatedMinutes))}
              </strong>
              . Adjust task or routine durations on the Calendar to restore free time.
            </p>
          </div>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span>{activeMode === 'passed' ? 'Elapsed Capacity' : 'Remaining Capacity'}</span>
            <CalendarDays className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
            {formatMinutesAsHours(activeSlice.totalCapacityMinutes)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {activeRangeText} &times; 24 hrs
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span>{activeMode === 'passed' ? 'Allocated (Passed Days)' : 'Allocated on Calendar'}</span>
            <Clock className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono text-blue-600 dark:text-blue-400">
            {formatMinutesDuration(activeSlice.totalAllocatedMinutes)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {formatMinutesAsHours(activeSlice.totalAllocatedMinutes)} ({allocatedPct}% of period)
          </div>
        </div>

        <div
          className={`rounded-xl border p-4 shadow-sm ${
            isDeficit
              ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
              : activeMode === 'passed'
              ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800'
              : 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
            <span>
              {activeMode === 'passed' ? 'Went Unallocated' : 'Free Time Available'}
            </span>
            {activeMode === 'passed' ? (
              <History className={`w-4 h-4 ${isDeficit ? 'text-rose-500' : 'text-amber-600'}`} />
            ) : (
              <PieChart className={`w-4 h-4 ${isDeficit ? 'text-rose-500' : 'text-emerald-600'}`} />
            )}
          </div>
          <div
            className={`mt-1.5 text-2xl font-extrabold font-mono ${
              isDeficit
                ? 'text-rose-600 dark:text-rose-400'
                : activeMode === 'passed'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatMinutesDuration(activeSlice.unallocatedMinutes)}
          </div>
          <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
            {formatMinutesAsHours(activeSlice.unallocatedMinutes)} (
            {isDeficit
              ? 'Over capacity'
              : activeMode === 'passed'
              ? `${unallocatedPct}% went unallocated`
              : `${unallocatedPct}% unallocated`}
            )
          </div>
        </div>
      </div>

      {/* Info Banner + Allocation Actions (Remaining mode only) */}
      <div
        className={`mb-4 px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
          activeMode === 'passed'
            ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800'
            : 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800'
        }`}
      >
        <div
          className={`flex items-center space-x-2 text-xs ${
            activeMode === 'passed'
              ? 'text-amber-900 dark:text-amber-200'
              : 'text-blue-900 dark:text-blue-200'
          }`}
        >
          <Info
            className={`w-4 h-4 shrink-0 ${
              activeMode === 'passed'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-blue-600 dark:text-blue-400'
            }`}
          />
          {activeMode === 'passed' ? (
            <span>
              <strong>Already Passed ({activeRangeText}):</strong> Historical summary of what was allocated on the Calendar vs. what went unallocated.
            </span>
          ) : (
            <span>
              Budget totals are <strong>read-only</strong> and synced directly from the Calendar for{' '}
              <strong>{activeRangeText}</strong>. To allocate free time, add a <strong>Task</strong> or{' '}
              <strong>Routine</strong> with a positive duration (&gt; 0 min).
            </span>
          )}
        </div>

        {activeMode === 'remaining' && (
          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={onOpenAddTask}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Task</span>
            </button>
            <button
              onClick={onOpenAddRoutine}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Routine</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Calendar-Synced Allocation Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden">
        <div className="bg-slate-50 dark:bg-slate-800/80 px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">
            {activeMode === 'passed' ? 'Passed Days Allocation' : 'Remaining Days Allocation'} &mdash;{' '}
            {MONTH_NAMES[selectedMonth]} {selectedYear} ({activeRangeText})
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Tasks &amp; Routines (&gt; 0 min)
          </span>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {/* Per-Goal Rows */}
          {activeSlice.goalAllocations.map(
            ({
              goal,
              taskMinutes,
              routineMinutes,
              inventoryMinutes,
              totalMinutes,
              taskOccurrences,
              routineOccurrences,
              inventoryCount
            }) => {
              const sharePct =
                activeSlice.totalCapacityMinutes > 0
                  ? Math.min(100, Math.round((totalMinutes / activeSlice.totalCapacityMinutes) * 1000) / 10)
                  : 0;

              return (
                <div
                  key={goal.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center space-x-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: goal.color || '#3b82f6' }}
                      />
                      <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {goal.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {goal.type}
                      </span>
                    </div>

                    {/* Calendar Source Breakdown (0m sources hidden) */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {taskMinutes > 0 && (
                        <span className="inline-flex items-center space-x-1">
                          <CheckSquare className="w-3 h-3 text-blue-500" />
                          <span>
                            Tasks: {formatMinutesDuration(taskMinutes)} ({taskOccurrences})
                          </span>
                        </span>
                      )}
                      {routineMinutes > 0 && (
                        <span className="inline-flex items-center space-x-1">
                          <Repeat className="w-3 h-3 text-purple-500" />
                          <span>
                            Routines: {formatMinutesDuration(routineMinutes)} ({routineOccurrences} day
                            {routineOccurrences === 1 ? '' : 's'})
                          </span>
                        </span>
                      )}
                      {inventoryMinutes > 0 && (
                        <span className="inline-flex items-center space-x-1 text-indigo-600 dark:text-indigo-400">
                          <span>
                            Inventory: {formatMinutesDuration(inventoryMinutes)} ({inventoryCount})
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Allocated Total + Share Bar */}
                  <div className="flex items-center space-x-4 shrink-0">
                    <div className="w-28 hidden md:block">
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${sharePct}%`,
                            backgroundColor: goal.color || '#3b82f6'
                          }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono text-right mt-0.5">
                        {sharePct}% of period
                      </div>
                    </div>

                    <div className="text-right font-mono min-w-[95px]">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatMinutesDuration(totalMinutes)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatMinutesAsHours(totalMinutes)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }
          )}

          {activeSlice.goalAllocations.length === 0 && activeSlice.otherAllocation.totalMinutes <= 0 && (
            <div className="px-6 py-6 text-center text-xs text-slate-400">
              No positive-duration allocations (&gt; 0 min) in this period.
            </div>
          )}

          {/* Other (Unassigned Tasks / Routines & Day Events) — hidden if 0m */}
          {activeSlice.otherAllocation.totalMinutes > 0 && (
          <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/20">
            <div className="min-w-0 flex-1">
              <div className="flex items-center space-x-2">
                <span className="w-3 h-3 rounded-full bg-slate-400 shrink-0" />
                <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
                  Other (Unassigned &amp; Calendar Events)
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {activeSlice.otherAllocation.taskMinutes > 0 && (
                  <span>
                    Tasks: {formatMinutesDuration(activeSlice.otherAllocation.taskMinutes)} (
                    {activeSlice.otherAllocation.taskOccurrences})
                  </span>
                )}
                {activeSlice.otherAllocation.routineMinutes > 0 && (
                  <span>
                    Routines: {formatMinutesDuration(activeSlice.otherAllocation.routineMinutes)} (
                    {activeSlice.otherAllocation.routineOccurrences})
                  </span>
                )}
                {activeSlice.otherAllocation.eventMinutes > 0 && (
                  <span>
                    Events: {formatMinutesDuration(activeSlice.otherAllocation.eventMinutes)} (
                    {activeSlice.otherAllocation.eventOccurrences})
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center space-x-4 shrink-0">
              <div className="w-28 hidden md:block">
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-slate-400 transition-all"
                    style={{
                      width: `${
                        activeSlice.totalCapacityMinutes > 0
                          ? Math.min(
                              100,
                              (activeSlice.otherAllocation.totalMinutes / activeSlice.totalCapacityMinutes) * 100
                            )
                          : 0
                      }%`
                    }}
                  />
                </div>
                <div className="text-[10px] text-slate-400 font-mono text-right mt-0.5">
                  {activeSlice.totalCapacityMinutes > 0
                    ? `${Math.round((activeSlice.otherAllocation.totalMinutes / activeSlice.totalCapacityMinutes) * 1000) / 10}% of period`
                    : '0% of period'}
                </div>
              </div>

              <div className="text-right font-mono min-w-[95px]">
                <div className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                  {formatMinutesDuration(activeSlice.otherAllocation.totalMinutes)}
                </div>
                <div className="text-[11px] text-slate-500">
                  {formatMinutesAsHours(activeSlice.otherAllocation.totalMinutes)}
                </div>
              </div>
            </div>
          </div>
          )}

          {/* Unallocated / Free Time Footer Row */}
          <div className="px-4 sm:px-6 py-4 bg-slate-50 dark:bg-slate-800/80 flex flex-wrap items-center justify-between gap-3 font-mono">
            <div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white uppercase">
                {activeMode === 'passed' ? 'Time That Went Unallocated' : 'Free Time Available to Allocate'}
              </div>
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                {activeMode === 'passed'
                  ? `Elapsed time not scheduled on the Calendar (${activeRangeText})`
                  : `Remaining unscheduled time in ${MONTH_NAMES[selectedMonth]} ${selectedYear} (${activeRangeText})`}
              </div>
            </div>
            <div className="text-right">
              <div
                className={`text-lg font-extrabold ${
                  isDeficit
                    ? 'text-rose-600'
                    : activeMode === 'passed'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatMinutesDuration(activeSlice.unallocatedMinutes)} {isDeficit && '(DEFICIT!)'}
              </div>
              <div className="text-[11px] text-slate-500">
                {formatMinutesAsHours(activeSlice.unallocatedMinutes)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Separate Shadow Time Availability & Budgeting */}
      <div className="mt-6 bg-white dark:bg-slate-900 rounded-xl border border-violet-200 dark:border-violet-800/70 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-violet-200 dark:border-violet-800/60 bg-violet-50/60 dark:bg-violet-950/25 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-violet-900 dark:text-violet-200">
              Shadow Time Availability &amp; Budgeting ({activeRangeText})
            </h3>
            <p className="text-[11px] text-violet-700/80 dark:text-violet-300/80">
              Shadow Capacity equals time allotted to Shadow tasks/routines/events. Shadow Allocated counts overlapping regular tasks
              {activeMode === 'remaining' ? ' + any regular budget overflow' : ''}.
            </p>
          </div>
          <span
            className={`text-xs font-mono font-bold px-2.5 py-1 rounded ${
              shadowBudget.shadowAvailableMinutes < 0
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                : 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200'
            }`}
          >
            Shadow Available: {formatMinutesDuration(shadowBudget.shadowAvailableMinutes)}
          </span>
        </div>

        <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div className="text-slate-500 dark:text-slate-400">Shadow Capacity (Allotted)</div>
            <div className="text-lg font-extrabold font-mono text-slate-900 dark:text-white mt-0.5">
              {formatMinutesDuration(shadowBudget.shadowCapacityMinutes)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Tasks: {formatMinutesDuration(shadowBudget.shadowTaskMinutes)} &bull; Routines: {formatMinutesDuration(shadowBudget.shadowRoutineMinutes)} &bull; Events: {formatMinutesDuration(shadowBudget.shadowEventMinutes)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-violet-50/70 dark:bg-violet-950/25 border border-violet-200 dark:border-violet-800">
            <div className="text-violet-700 dark:text-violet-300">Shadow Allocated</div>
            <div className="text-lg font-extrabold font-mono text-violet-700 dark:text-violet-300 mt-0.5">
              {formatMinutesDuration(shadowBudget.shadowAllocatedMinutes)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Overlapping Regular: {formatMinutesDuration(shadowBudget.overlappingRegularMinutes)}
              {activeMode === 'remaining' && ` • Overflow: ${formatMinutesDuration(shadowBudget.regularOverflowMinutes)}`}
            </div>
          </div>
          <div
            className={`p-3 rounded-lg border ${
              shadowBudget.shadowAvailableMinutes < 0
                ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800'
                : 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
            }`}
          >
            <div
              className={
                shadowBudget.shadowAvailableMinutes < 0
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }
            >
              Shadow Time Available
            </div>
            <div
              className={`text-lg font-extrabold font-mono mt-0.5 ${
                shadowBudget.shadowAvailableMinutes < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {formatMinutesDuration(shadowBudget.shadowAvailableMinutes)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {formatMinutesAsHours(shadowBudget.shadowAvailableMinutes)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
