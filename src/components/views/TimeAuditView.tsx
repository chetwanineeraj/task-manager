import React, { useMemo, useState, useEffect } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { formatDate, getTodayDateStr } from '../../utils/dateUtils';
import { formatMinutesDuration } from '../../utils/budgetUtils';
import {
  computeDayAudit,
  computeRangeAudit,
  getMondayWeekDates,
  getMonthDateRange,
  DayAuditSummary
} from '../../utils/auditUtils';
import { Activity, Calendar, ChevronLeft, ChevronRight, Clock, AlertTriangle, CheckCircle2, PauseCircle } from 'lucide-react';

type AuditHorizon = 'daily' | 'weekly' | 'monthly';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const shiftDateStr = (dateStr: string, deltaDays: number): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDate(dt);
};

const shiftYearMonth = (ym: string, deltaMonths: number): string => {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
};

const formatDateLabel = (dateStr: string): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${WEEKDAY_SHORT[dt.getDay()]} ${String(d).padStart(2, '0')} ${dt.toLocaleDateString('en-US', { month: 'short' })}`;
};

export const TimeAuditView: React.FC = () => {
  const { tasks, routines } = usePlanner();
  const [horizon, setHorizon] = useState<AuditHorizon>('daily');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const todayStr = getTodayDateStr();

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [weekAnchorDate, setWeekAnchorDate] = useState<string>(todayStr);
  const [selectedMonth, setSelectedMonth] = useState<string>(todayStr.slice(0, 7));

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const dailyAudit = useMemo(
    () => computeDayAudit(selectedDate, todayStr, nowMs, tasks, routines),
    [selectedDate, todayStr, nowMs, tasks, routines]
  );

  const weeklyDates = useMemo(() => getMondayWeekDates(weekAnchorDate), [weekAnchorDate]);
  const weeklyAudit = useMemo(
    () => computeRangeAudit(weeklyDates, todayStr, nowMs, tasks, routines),
    [weeklyDates, todayStr, nowMs, tasks, routines]
  );

  const monthlyDates = useMemo(() => getMonthDateRange(selectedMonth), [selectedMonth]);
  const monthlyAudit = useMemo(
    () => computeRangeAudit(monthlyDates, todayStr, nowMs, tasks, routines),
    [monthlyDates, todayStr, nowMs, tasks, routines]
  );

  const activeTotals =
    horizon === 'daily'
      ? {
          elapsedMinutes: dailyAudit.elapsedMinutes,
          actualLoggedMinutes: dailyAudit.actualLoggedMinutes,
          emptyTimeMinutes: dailyAudit.emptyTimeMinutes,
          explicitEmptyTimeMinutes: dailyAudit.explicitEmptyTimeMinutes,
          silentUnloggedMinutes: dailyAudit.silentUnloggedMinutes,
          passedWithoutProperLoggingMinutes: dailyAudit.passedWithoutProperLoggingMinutes,
          loggedPctOfElapsed: dailyAudit.loggedPctOfElapsed
        }
      : horizon === 'weekly'
      ? weeklyAudit
      : monthlyAudit;

  const actualPct =
    activeTotals.elapsedMinutes > 0
      ? Math.min(100, (activeTotals.actualLoggedMinutes / activeTotals.elapsedMinutes) * 100)
      : 0;
  const explicitEmptyPct =
    activeTotals.elapsedMinutes > 0
      ? Math.min(100 - actualPct, (activeTotals.explicitEmptyTimeMinutes / activeTotals.elapsedMinutes) * 100)
      : 0;

  const renderDayRows = (days: DayAuditSummary[]) => (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5 font-bold">Date</th>
              <th className="px-4 py-2.5 font-bold">Elapsed</th>
              <th className="px-4 py-2.5 font-bold text-emerald-700 dark:text-emerald-400">Play-Logged</th>
              <th className="px-4 py-2.5 font-bold text-amber-700 dark:text-amber-400">Explicit Empty</th>
              <th className="px-4 py-2.5 font-bold text-rose-700 dark:text-rose-400">Total Empty (Not Play-Logged)</th>
              <th className="px-4 py-2.5 font-bold">Efficiency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {days.map(day => {
              const isFuture = day.dateStr > todayStr;
              const isToday = day.dateStr === todayStr;
              return (
                <tr
                  key={day.dateStr}
                  onClick={() => {
                    setSelectedDate(day.dateStr);
                    setHorizon('daily');
                  }}
                  className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                    isToday ? 'bg-teal-50/50 dark:bg-teal-950/20' : ''
                  } ${isFuture ? 'opacity-50' : ''}`}
                >
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {formatDateLabel(day.dateStr)}
                    {isToday && (
                      <span className="ml-2 text-[9px] px-1.5 py-0.2 rounded bg-teal-600 text-white uppercase font-bold">
                        Today
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                    {formatMinutesDuration(day.elapsedMinutes)}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatMinutesDuration(day.actualLoggedMinutes)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-amber-700 dark:text-amber-400">
                    {formatMinutesDuration(day.explicitEmptyTimeMinutes)}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-rose-700 dark:text-rose-400">
                    {formatMinutesDuration(day.emptyTimeMinutes)}
                    <span className="ml-1 text-[10px] font-normal text-slate-400">
                      ({formatMinutesDuration(day.silentUnloggedMinutes)} un-played)
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono">
                    <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                      day.loggedPctOfElapsed >= 60
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : day.loggedPctOfElapsed >= 25
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300'
                    }`}>
                      {day.loggedPctOfElapsed.toFixed(1)}%
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Horizon Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-sm">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Time Utilization &amp; Logging Audit
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Compares productive logged time (excluding Empty Time) against elapsed time.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {(
              [
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly (Mon–Sun)' },
                { id: 'monthly', label: 'Monthly' }
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                onClick={() => setHorizon(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                  horizon === tab.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Period Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm text-xs">
        <div className="flex items-center space-x-2">
          <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span className="font-bold text-slate-800 dark:text-slate-100">
            {horizon === 'daily' && `Day: ${formatDateLabel(selectedDate)} (${selectedDate})`}
            {horizon === 'weekly' && `Week (Mon–Sun): ${weeklyDates[0]} → ${weeklyDates[6]}`}
            {horizon === 'monthly' && `Month: ${selectedMonth}`}
          </span>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              if (horizon === 'daily') setSelectedDate(prev => shiftDateStr(prev, -1));
              else if (horizon === 'weekly') setWeekAnchorDate(prev => shiftDateStr(prev, -7));
              else setSelectedMonth(prev => shiftYearMonth(prev, -1));
            }}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Previous period"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {horizon === 'daily' && (
            <input
              type="date"
              value={selectedDate}
              onChange={e => e.target.value && setSelectedDate(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono"
            />
          )}
          {horizon === 'weekly' && (
            <input
              type="date"
              value={weekAnchorDate}
              onChange={e => e.target.value && setWeekAnchorDate(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono"
            />
          )}
          {horizon === 'monthly' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={e => e.target.value && setSelectedMonth(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono"
            />
          )}

          <button
            onClick={() => {
              if (horizon === 'daily') setSelectedDate(prev => shiftDateStr(prev, 1));
              else if (horizon === 'weekly') setWeekAnchorDate(prev => shiftDateStr(prev, 7));
              else setSelectedMonth(prev => shiftYearMonth(prev, 1));
            }}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Next period"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setSelectedDate(todayStr);
              setWeekAnchorDate(todayStr);
              setSelectedMonth(todayStr.slice(0, 7));
            }}
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-slate-700 dark:text-slate-200"
          >
            Current
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>Total Elapsed Time</span>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
            {formatMinutesDuration(activeTotals.elapsedMinutes)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Wall-clock time elapsed in selected period
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <span>Play-Button Logged</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-emerald-700 dark:text-emerald-400">
            {formatMinutesDuration(activeTotals.actualLoggedMinutes)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {activeTotals.loggedPctOfElapsed.toFixed(1)}% of elapsed (excludes Empty &amp; un-played)
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-400">
            <span>Explicit Empty Time</span>
            <PauseCircle className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-amber-700 dark:text-amber-400">
            {formatMinutesDuration(activeTotals.explicitEmptyTimeMinutes)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Captured on the Empty Time fallback task
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-400">
            <span>Total Empty (Not Play-Logged)</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-rose-700 dark:text-rose-400">
            {formatMinutesDuration(activeTotals.emptyTimeMinutes)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {formatMinutesDuration(activeTotals.silentUnloggedMinutes)} un-played + {formatMinutesDuration(activeTotals.explicitEmptyTimeMinutes)} explicit empty
          </p>
        </div>
      </div>

      {/* Stacked Breakdown Bar */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
          <span>Time Accountability Distribution</span>
          <span className="font-mono">{activeTotals.loggedPctOfElapsed.toFixed(1)}% Play-button logged</span>
        </div>
        <div className="h-4 w-full rounded-full bg-rose-100 dark:bg-rose-950/60 overflow-hidden flex border border-slate-200 dark:border-slate-700">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${actualPct}%` }}
            title={`Play-Button Logged: ${formatMinutesDuration(activeTotals.actualLoggedMinutes)}`}
          />
          <div
            className="h-full bg-amber-400 transition-all"
            style={{ width: `${explicitEmptyPct}%` }}
            title={`Explicit Empty Time: ${formatMinutesDuration(activeTotals.explicitEmptyTimeMinutes)}`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
          <span className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            <span>Play-Logged ({formatMinutesDuration(activeTotals.actualLoggedMinutes)})</span>
          </span>
          <span className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
            <span>Explicit Empty ({formatMinutesDuration(activeTotals.explicitEmptyTimeMinutes)})</span>
          </span>
          <span className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-300 dark:bg-rose-800 inline-block" />
            <span>Un-played / Counted as Empty ({formatMinutesDuration(activeTotals.silentUnloggedMinutes)})</span>
          </span>
        </div>
      </div>

      {/* Horizon Detail Section */}
      {horizon === 'daily' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Logged Entries for {formatDateLabel(selectedDate)}
          </h3>
          {dailyAudit.entries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No Play/Pause legs recorded for this day (all elapsed time counted as Empty).
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {dailyAudit.entries.map(item => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center space-x-2">
                      <span
                        className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded font-bold ${
                          item.source === 'empty'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                            : item.source === 'active-leg'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        }`}
                      >
                        {item.source === 'empty'
                          ? 'Empty'
                          : item.source === 'active-leg'
                          ? 'In Progress'
                          : item.source}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {item.title}
                      </span>
                    </div>
                    {item.detail && (
                      <div className="text-[11px] text-slate-500 mt-0.5">{item.detail}</div>
                    )}
                  </div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                    {formatMinutesDuration(item.minutes)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {horizon === 'weekly' && renderDayRows(weeklyAudit.days)}
      {horizon === 'monthly' && renderDayRows(monthlyAudit.days)}
    </div>
  );
};
