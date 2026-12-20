import React, { useMemo, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import {
  getDaysInMonth,
  getMonthWeeks,
  getTaskDurationOnDate,
  isDateInEffectiveRange,
  isEventForDate,
  isRoutineScheduledOnDate,
  isTaskScheduledOnDate,
  isTaskSkippedOnDate,
  resolveDayType
} from '../../utils/dateUtils';
import { formatMinutesDuration } from '../../utils/budgetUtils';
import { Task } from '../../types';
import {
  CalendarDays,
  CalendarRange,
  Layers,
  Clock,
  ChevronLeft,
  ChevronRight,
  Calendar,
  X
} from 'lucide-react';

interface MultiHorizonViewProps {
  initialHorizon?: 'week' | 'month' | 'year';
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const MultiHorizonView: React.FC<MultiHorizonViewProps> = ({ initialHorizon = 'week' }) => {
  const { goals, tasks, routines, dayEvents, dayClassifications } = usePlanner();

  const [horizon, setHorizon] = useState<'week' | 'month' | 'year'>(initialHorizon);
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [smallTaskThreshold] = useState<number>(30);
  const [inspectBundledTasks, setInspectBundledTasks] = useState<{ weekLabel: string; tasks: Task[] } | null>(null);

  const monthWeeks = getMonthWeeks(selectedYear, selectedMonth);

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

  // Group tasks into weeks for the selected month
  const getTasksForGoalAndWeek = (goalId: string, startDay: number, endDay: number) => {
    return tasks.filter(t => {
      if (t.isPastSnapshot || t.status === 'archived') return false;
      if (t.goalId !== goalId) return false;
      if (t.estimatedDuration < smallTaskThreshold) return false;

      const sdt = t.sdt || '';
      const datePart = sdt.split(' ')[0] || sdt.split('T')[0];
      if (!datePart) return false;

      const [y, m, d] = datePart.split('-').map(Number);
      return y === selectedYear && m === selectedMonth + 1 && d >= startDay && d <= endDay;
    });
  };

  // Club Small Tasks row
  const getSmallTasksForWeek = (startDay: number, endDay: number) => {
    return tasks.filter(t => {
      if (t.isPastSnapshot || t.status === 'archived') return false;
      if (t.estimatedDuration >= smallTaskThreshold) return false;

      const sdt = t.sdt || '';
      const datePart = sdt.split(' ')[0] || sdt.split('T')[0];
      if (!datePart) return false;

      const [y, m, d] = datePart.split('-').map(Number);
      return y === selectedYear && m === selectedMonth + 1 && d >= startDay && d <= endDay;
    });
  };

  // Dynamic Month Rollup computed strictly from user's real tasks, routines & day events
  const monthRollup = useMemo(() => {
    const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
    const monthStr = String(selectedMonth + 1).padStart(2, '0');
    const activeTasks = tasks.filter(t => t.status !== 'archived');

    const taskGroupMap = new Map<string, { title: string; count: number; totalMinutes: number }>();
    const routineGroupMap = new Map<string, { id: string; name: string; count: number; totalMinutes: number }>();
    const eventGroupMap = new Map<string, { title: string; count: number; totalMinutes: number }>();

    routines
      .filter(r => !r.isPastSnapshot)
      .forEach(r => {
        routineGroupMap.set(r.id, {
          id: r.id,
          name: r.name,
          count: 0,
          totalMinutes: 0
        });
      });

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${selectedYear}-${monthStr}-${String(day).padStart(2, '0')}`;
      const dayType = resolveDayType(dateStr, dayClassifications);

      for (const task of activeTasks) {
        if (task.isEmptyTimeTask || task.sourceEventId || task.sourceRoutineId) continue;
        if (isTaskSkippedOnDate(task, dateStr)) continue;
        if (!isTaskScheduledOnDate(task, dateStr, dayType)) continue;

        const mins = getTaskDurationOnDate(task, dateStr, dayType);
        if (mins <= 0) continue;
        const key = task.title.trim().toLowerCase();
        const existing = taskGroupMap.get(key);
        if (existing) {
          existing.count += 1;
          existing.totalMinutes += mins;
        } else {
          taskGroupMap.set(key, { title: task.title, count: 1, totalMinutes: mins });
        }
      }

      for (const routine of routines) {
        if (routine.defaultDuration <= 0) continue;
        if (!isRoutineScheduledOnDate(routine, dateStr, dayType)) continue;

        const liveTarget = routineGroupMap.get(routine.id);
        if (liveTarget) {
          liveTarget.count += 1;
          liveTarget.totalMinutes += routine.defaultDuration;
        } else {
          // Historical snapshot from earlier in this month: fold into the same routine name
          const byName = Array.from(routineGroupMap.values()).find(
            entry => entry.name.toLowerCase() === routine.name.toLowerCase()
          );
          if (byName) {
            byName.count += 1;
            byName.totalMinutes += routine.defaultDuration;
          }
        }
      }

      for (const evt of dayEvents) {
        if (evt.duration <= 0) continue;
        if (!isDateInEffectiveRange(dateStr, evt.effectiveFrom, evt.effectiveUntil)) continue;
        if (!isEventForDate(evt, dateStr, dayType)) continue;

        const cleanTitle = evt.title.replace(/^\d\d:\d\d\s*/, '').trim();
        const key = cleanTitle.toLowerCase();
        const existing = eventGroupMap.get(key);
        if (existing) {
          existing.count += 1;
          existing.totalMinutes += evt.duration;
        } else {
          eventGroupMap.set(key, { title: cleanTitle, count: 1, totalMinutes: evt.duration });
        }
      }
    }

    return {
      clubbedTasks: Array.from(taskGroupMap.values()).filter(t => t.totalMinutes > 0).sort((a, b) => b.count - a.count),
      routineCounts: Array.from(routineGroupMap.values()).filter(r => r.count > 0 && r.totalMinutes > 0),
      clubbedEvents: Array.from(eventGroupMap.values()).filter(e => e.totalMinutes > 0).sort((a, b) => b.count - a.count)
    };
  }, [selectedYear, selectedMonth, tasks, routines, dayEvents, dayClassifications]);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-7xl mx-auto w-full font-sans">
      {/* Top Controls: Horizon Switchers & Month/Year Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center space-x-2">
            <CalendarDays className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight uppercase font-mono">
              {horizon === 'week' && `WEEK VIEW — ${MONTH_NAMES[selectedMonth].toUpperCase()} ${selectedYear}`}
              {horizon === 'month' && `MONTH VIEW — ${MONTH_NAMES[selectedMonth].toUpperCase()} ${selectedYear}`}
              {horizon === 'year' && `YEAR STRATEGIC OVERVIEW (${selectedYear})`}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            FR-4 Multi-Horizon Rollup Engine &bull; Live rollup from your scheduled Tasks, Routines &amp; Events
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month & Year Selector */}
          <div className="flex items-center space-x-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm text-xs">
            <button
              onClick={handlePrevMonth}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(parseInt(e.target.value, 10))}
              className="bg-transparent font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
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
              className="bg-transparent font-bold font-mono text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              {[2025, 2026, 2027, 2028, 2029, 2030].map(y => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              onClick={handleNextMonth}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              title="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {horizon !== 'week' && (
            <button
              onClick={() => setHorizon('week')}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
            >
              [ Switch: Week ]
            </button>
          )}
          {horizon !== 'month' && (
            <button
              onClick={() => setHorizon('month')}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
            >
              [ Switch: Month ]
            </button>
          )}
          {horizon !== 'year' && (
            <button
              onClick={() => setHorizon('year')}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800"
            >
              [ Switch: Year ]
            </button>
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 1. WEEK VIEW (W1 - W5 MATRIX) — WIREFRAME 4               */}
      {/* ========================================================= */}
      {horizon === 'week' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 font-mono text-slate-700 dark:text-slate-200">
                    <th className="py-3 px-4 font-bold border-r border-slate-200 dark:border-slate-800 w-44">
                      Goal / Group
                    </th>
                    {monthWeeks.map(w => (
                      <th
                        key={w.weekLabel}
                        className="py-3 px-3 font-bold border-r border-slate-200 dark:border-slate-800 last:border-r-0 min-w-[130px]"
                      >
                        <div>{w.weekLabel}</div>
                        <div className="text-[10px] text-slate-500 font-normal">{w.shortRange}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                  {/* Distinct Tasks per Goal */}
                  {goals.map(g => (
                    <tr key={g.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-bold border-r border-slate-200 dark:border-slate-800 font-sans text-slate-900 dark:text-white bg-slate-50/30 dark:bg-slate-800/70">
                        <div>{g.name.split('—')[0].trim()}</div>
                        <span className="text-[10px] font-mono text-slate-400 font-normal">
                          (Distinct)
                        </span>
                      </td>

                      {monthWeeks.map(w => {
                        const weekTasks = getTasksForGoalAndWeek(g.id, w.startDay, w.endDay);
                        return (
                          <td
                            key={w.weekLabel}
                            className="py-3 px-3 border-r border-slate-200 dark:border-slate-800 last:border-r-0 align-top"
                          >
                            {weekTasks.length === 0 ? (
                              <span className="text-slate-300 dark:text-slate-700 font-mono">--</span>
                            ) : (
                              <ul className="space-y-1 font-sans">
                                {weekTasks.map(t => (
                                  <li
                                    key={t.id}
                                    className="text-xs text-slate-800 dark:text-slate-200 flex items-start"
                                  >
                                    <span className="text-blue-500 mr-1.5 shrink-0">&bull;</span>
                                    <span className="font-medium hover:text-blue-600 cursor-pointer">
                                      {t.title}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}

                  {/* Club Small Tasks (<30m) Dedicated Aggregation Row */}
                  <tr className="bg-amber-50/40 dark:bg-amber-950/20 border-t-2 border-amber-200 dark:border-amber-800/60">
                    <td className="py-3 px-4 font-bold border-r border-slate-200 dark:border-slate-800 text-amber-800 dark:text-amber-300 font-sans">
                      <div>Club Small</div>
                      <div className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                        Tasks (&lt;{smallTaskThreshold}m)
                      </div>
                    </td>

                    {monthWeeks.map(w => {
                      const smallTasks = getSmallTasksForWeek(w.startDay, w.endDay);
                      const count = smallTasks.length;
                      return (
                        <td
                          key={w.weekLabel}
                          className="py-3 px-3 border-r border-slate-200 dark:border-slate-800 last:border-r-0 align-middle"
                        >
                          {count > 0 ? (
                            <button
                              onClick={() => setInspectBundledTasks({ weekLabel: w.weekLabel, tasks: smallTasks })}
                              className="px-2.5 py-1 text-xs font-mono font-semibold rounded bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/60 dark:hover:bg-amber-800/80 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 transition-colors shadow-sm"
                            >
                              [{count} tasks bundled]
                            </button>
                          ) : (
                            <span className="text-slate-400 font-mono text-[11px]">[0 bundled]</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>
                * Week View isolates distinct tasks per goal across W1 – W5 while grouping low-duration items into Club Small Tasks to keep the grid scannable.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 2. MONTH VIEW (LIVE OPERATIONAL ROLLUP)                   */}
      {/* ========================================================= */}
      {horizon === 'month' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
            {/* Clubbed Tasks (from real tasks scheduled in selected month) */}
            <div>
              <div className="flex items-center space-x-2 mb-3">
                <Layers className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white font-mono">
                  Clubbed Tasks ({MONTH_NAMES[selectedMonth]} {selectedYear})
                </h3>
              </div>
              <p className="text-xs text-slate-500 mb-3">
                Groups tasks scheduled in {MONTH_NAMES[selectedMonth]} {selectedYear} by title with occurrence counts and total time.
              </p>
              {monthRollup.clubbedTasks.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  No tasks scheduled in {MONTH_NAMES[selectedMonth]} {selectedYear}.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2.5 font-mono text-xs">
                  {monthRollup.clubbedTasks.map(item => (
                    <div
                      key={item.title}
                      className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 rounded-lg font-semibold shadow-sm"
                    >
                      [ {item.title} (x{item.count}
                      {item.totalMinutes > 0 ? ` · ${formatMinutesDuration(item.totalMinutes)}` : ''}) ]
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Daily Routine Tasks (Live Calendar Occurrences) */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center space-x-2 mb-3">
                <Clock className="w-5 h-5 text-purple-600" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white font-mono">
                  Routine Tasks (Scheduled Calendar Occurrences)
                </h3>
              </div>
              <p className="text-xs text-slate-500 mb-3">
                Aggregated count of your active routines matching day types in {MONTH_NAMES[selectedMonth]} {selectedYear}.
              </p>
              {monthRollup.routineCounts.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  No routines active in {MONTH_NAMES[selectedMonth]} {selectedYear}.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2.5 font-mono text-xs">
                  {monthRollup.routineCounts.map(r => (
                    <div
                      key={r.id}
                      className="px-3 py-1.5 bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800 rounded-lg font-semibold shadow-sm"
                    >
                      [ {r.name} ({r.count}d · {formatMinutesDuration(r.totalMinutes)}) ]
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Day Events (Live Calendar Events) */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center space-x-2 mb-3">
                <Calendar className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white font-mono">
                  Day Events ({MONTH_NAMES[selectedMonth]} {selectedYear})
                </h3>
              </div>
              {monthRollup.clubbedEvents.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  No day events scheduled in {MONTH_NAMES[selectedMonth]} {selectedYear}.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2.5 font-mono text-xs">
                  {monthRollup.clubbedEvents.map(evt => (
                    <div
                      key={evt.title}
                      className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 rounded-lg font-semibold shadow-sm"
                    >
                      [ {evt.title} (x{evt.count} · {formatMinutesDuration(evt.totalMinutes)}) ]
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 3. YEAR VIEW (STRATEGIC OVERVIEW) — FR-4.3                */}
      {/* ========================================================= */}
      {horizon === 'year' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
          <div className="flex items-center space-x-2 mb-4">
            <CalendarRange className="w-5 h-5 text-purple-600" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white font-mono">
              12-Month Strategic Rollup &amp; Goal Milestone Attainment
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 px-3">Goal</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Target (Hrs)</th>
                  <th className="py-2.5 px-3">Logged (Hrs)</th>
                  <th className="py-2.5 px-3">Milestones / Pct</th>
                  <th className="py-2.5 px-3">Annual Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {goals.map(g => (
                  <tr key={g.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-sans font-bold text-slate-900 dark:text-white">
                      {g.name}
                    </td>
                    <td className="py-3 px-3 capitalize">{g.type}</td>
                    <td className="py-3 px-3">{g.targetHours !== undefined ? `${g.targetHours} hrs` : '--'}</td>
                    <td className="py-3 px-3 text-emerald-600 font-bold">{g.loggedHours ?? 0} hrs</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center space-x-2 font-sans font-semibold">
                        <span>{g.completionPercentage}%</span>
                        <div className="w-24 bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-purple-600 h-full rounded-full"
                            style={{ width: `${g.completionPercentage}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-sans">
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {g.completionPercentage >= 50 ? 'On Track' : 'In Progress'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal for Bundled Small Tasks Drilldown */}
      {inspectBundledTasks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-amber-200 dark:border-amber-900/50 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-amber-50 dark:bg-amber-950/30">
              <span className="font-bold text-xs text-amber-800 dark:text-amber-300 font-mono">
                Bundled Small Tasks ({inspectBundledTasks.weekLabel})
              </span>
              <button
                onClick={() => setInspectBundledTasks(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 max-h-[60vh] overflow-y-auto text-xs">
              {inspectBundledTasks.tasks.map(t => (
                <div
                  key={t.id}
                  className="p-2.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200">
                    <span>{t.title}</span>
                    <span className="text-[11px] font-mono text-amber-600">{t.estimatedDuration} mins</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{t.description || 'No description'}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
