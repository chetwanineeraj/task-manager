import React, { useState, useMemo } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { Task, DayEvent, DayType, Routine } from '../../types';
import {
  parseTimeToMinutes,
  formatTime12Hour,
  formatTimeWithBoth,
  extractTimePart,
  formatDate,
  isEventForDate,
  resolveDayType,
  isDateInEffectiveRange,
  getTodayDateStr,
  isTaskScheduledOnDate,
  isTaskCompletedOnDate,
  isTaskSkippedOnDate,
  isTaskRepeating,
  isRoutineScheduledOnDate,
  isRoutineCompletedOnDate
} from '../../utils/dateUtils';
import { getDateAllocatedMinutes, formatMinutesDuration } from '../../utils/budgetUtils';
import { EditTaskModal } from '../modals/EditTaskModal';
import { EditRoutineModal } from '../modals/EditRoutineModal';
import { EditEventModal } from '../modals/EditEventModal';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Share2,
  Bell,
  Clock,
  Plus,
  Trash2,
  CheckCircle2,
  Repeat,
  Layers,
  ListOrdered,
  X,
  CalendarDays,
  Check,
  Tag,
  Edit2,
  Lock
} from 'lucide-react';

interface VisualCalendarViewProps {
  onOpenAddTask: (date?: string) => void;
  onOpenAddEvent: (date?: string) => void;
}

export const VisualCalendarView: React.FC<VisualCalendarViewProps> = ({
  onOpenAddTask,
  onOpenAddEvent
}) => {
  const {
    tasks,
    dayEvents,
    dayClassifications,
    setDayClassification,
    goals,
    routines,
    syncEnabled,
    setSyncEnabled,
    externalEvents,
    syncLogs,
    simulateExternalEventChange,
    simulateExternalEventDelete,
    simulateExternalEventCreate
  } = usePlanner();

  // Dynamic Month & Year Navigation State (Defaults to current month & year)
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());

  // Active Week Offset for Week Strip View (0 = current week)
  const [weekOffset, setWeekOffset] = useState<number>(0);

  // Calendar View Horizon Mode: 'month_grid' | 'week_strip' | 'wireframe_5day'
  const [calendarViewMode, setCalendarViewMode] = useState<'month_grid' | 'week_strip' | 'wireframe_5day'>('month_grid');

  // Day Agenda Inspector Modal State (opened on day click)
  const [activeDayDate, setActiveDayDate] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [editingEvent, setEditingEvent] = useState<DayEvent | null>(null);

  const todayStr = getTodayDateStr();

  // Show/hide External Calendar Simulator Drawer
  const [showSyncDrawer, setShowSyncDrawer] = useState<boolean>(false);

  // Time & Timeline Order Settings
  const [timelineViewMode, setTimelineViewMode] = useState<'chronological' | 'grouped'>('chronological');
  const [use12HourFormat, setUse12HourFormat] = useState<boolean>(true);

  // New simulated external event inputs
  const [newExtTitle, setNewExtTitle] = useState('');
  const [newExtStart, setNewExtStart] = useState('2026-11-28T14:00:00');
  const [newExtEnd, setNewExtEnd] = useState('2026-11-28T15:00:00');

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Helper to determine day type classification (dynamic fallback: Sunday -> holiday, Saturday -> partial)
  const getDayType = (dateStr: string): DayType => resolveDayType(dateStr, dayClassifications);

  // Cycle day type classification when user clicks badge
  const cycleDayType = (dateStr: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const current = getDayType(dateStr);
    const next: DayType = current === 'workday' ? 'partial' : current === 'partial' ? 'holiday' : 'workday';
    setDayClassification([dateStr], next);
  };

  // Helper to get tasks for a date (scheduled date, task recurrence, or active reminders)
  const getTasksForDate = (dateStr: string) => {
    const dayType = getDayType(dateStr);
    return tasks.filter(t => isTaskScheduledOnDate(t, dateStr, dayType));
  };

  // Helper to get day events for a date (including repeating events: daily, weekday, holiday, weekly, monthly, yearly)
  const getDayEventsForDate = (dateStr: string) => {
    const dayType = getDayType(dateStr);
    return dayEvents.filter(
      e => isDateInEffectiveRange(dateStr, e.effectiveFrom, e.effectiveUntil) && isEventForDate(e, dateStr, dayType)
    );
  };

  // Helper to get routines matching day type, frequency, and start/effective dates
  const getRoutinesForDate = (dateStr: string) => {
    const dayType = getDayType(dateStr);
    return routines.filter(r => isRoutineScheduledOnDate(r, dateStr, dayType));
  };

  // Goal badge helper
  const getGoalBadge = (goalId?: string) => {
    if (!goalId) return '';
    if (goalId === 'goal-1') return 'G1';
    if (goalId === 'goal-2') return 'G2';
    if (goalId === 'goal-3') return 'G3';
    const found = goals.findIndex(g => g.id === goalId);
    return found >= 0 ? `G${found + 1}` : 'G';
  };

  // Format time for display
  const formatTimeDisplay = (timeStr?: string) => {
    if (!timeStr) return '--:--';
    if (use12HourFormat) {
      return formatTime12Hour(timeStr);
    }
    const clean = extractTimePart(timeStr) || timeStr;
    return clean.slice(0, 5);
  };

  // Month navigation helpers
  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear(selectedYear - 1);
    } else {
      setSelectedMonth(selectedMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear(selectedYear + 1);
    } else {
      setSelectedMonth(selectedMonth + 1);
    }
  };

  const handleGoToToday = () => {
    setSelectedYear(2026);
    setSelectedMonth(10); // Nov
    setWeekOffset(0);
  };

  // Generate Month Grid Matrix (35 to 42 cells)
  const monthGridDays = useMemo(() => {
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const firstDayIndex = new Date(selectedYear, selectedMonth, 1).getDay(); // 0 = Sun, 1 = Mon ...
    
    // We start weeks on Sunday (0) or Monday (1)
    const startOffset = firstDayIndex; // Sunday-first
    const days = [];

    // Previous month padding
    const prevMonthDays = new Date(selectedYear, selectedMonth, 0).getDate();
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const m = selectedMonth === 0 ? 12 : selectedMonth;
      const y = selectedMonth === 0 ? selectedYear - 1 : selectedYear;
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: false,
        dayOfWeek: new Date(y, m - 1, d).getDay()
      });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: true,
        dayOfWeek: new Date(selectedYear, selectedMonth, d).getDay()
      });
    }

    // Next month padding to reach full rows (multiples of 7: 35 or 42)
    const totalSlots = days.length <= 35 ? 35 : 42;
    const remainingSlots = totalSlots - days.length;
    for (let d = 1; d <= remainingSlots; d++) {
      const m = selectedMonth === 11 ? 1 : selectedMonth + 2;
      const y = selectedMonth === 11 ? selectedYear + 1 : selectedYear;
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: false,
        dayOfWeek: new Date(y, m - 1, d).getDay()
      });
    }

    return days;
  }, [selectedYear, selectedMonth]);

  // Generate Week Strip Days based on weekOffset from Monday of the current week
  const weekStripDays = useMemo(() => {
    const now = new Date();
    const diffToMonday = (now.getDay() + 6) % 7;
    const baseMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);
    baseMonday.setDate(baseMonday.getDate() + weekOffset * 7);

    const days = [];
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    for (let i = 0; i < 7; i++) {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + i);
      const dateStr = formatDate(d);
      const dayName = dayLabels[i];
      const displayDate = d.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
      days.push({ dateStr, dayName, displayDate, fullDate: d });
    }
    return days;
  }, [weekOffset]);

  // Specific 5-day wireframe slice from FR-7
  const wireframeDays = [
    { dateStr: '2026-11-27', dayName: 'Mon', displayDate: '27 Nov' },
    { dateStr: '2026-11-28', dayName: 'Tue', displayDate: '28 Nov' },
    { dateStr: '2026-11-29', dayName: 'Wed', displayDate: '29 Nov' },
    { dateStr: '2026-11-30', dayName: 'Thu', displayDate: '30 Nov' },
    { dateStr: '2026-12-01', dayName: 'Fri', displayDate: '01 Dec' }
  ];

  // Build unified schedule for active day inspector modal
  const activeDaySchedule = useMemo(() => {
    if (!activeDayDate) return [];
    const dateEvents = getDayEventsForDate(activeDayDate);
    const dateRoutines = getRoutinesForDate(activeDayDate);
    const dateTasks = getTasksForDate(activeDayDate);

    return [
      ...dateEvents.map(evt => ({
        id: 'evt-' + evt.id,
        kind: 'event' as const,
        title: evt.title.replace(/^\d\d:\d\d\s*/, ''),
        timeStr: evt.time,
        timeMinutes: parseTimeToMinutes(evt.time),
        duration: evt.duration,
        repeat: evt.repeat,
        sourceEvent: evt
      })),
      ...dateRoutines.map(routine => ({
        id: 'rout-' + routine.id,
        kind: 'routine' as const,
        title: routine.name,
        timeStr: routine.time || '07:00',
        timeMinutes: parseTimeToMinutes(routine.time || '07:00'),
        duration: routine.defaultDuration,
        goalBadge: getGoalBadge(routine.goalId),
        repeat: routine.frequency,
        isCompleted: isRoutineCompletedOnDate(routine, activeDayDate),
        sourceRoutine: routine
      })),
      ...dateTasks.map(task => {
        const rawTime = task.sdt ? (task.sdt.split(' ')[1] || task.sdt.split('T')[1] || '10:00') : '10:00';
        const completedOnDate = isTaskCompletedOnDate(task, activeDayDate);
        const skippedOnDate = isTaskSkippedOnDate(task, activeDayDate);
        return {
          id: 'task-' + task.id,
          kind: 'task' as const,
          title: task.title,
          description: task.description,
          timeStr: rawTime,
          timeMinutes: parseTimeToMinutes(task.sdt || rawTime),
          duration: task.estimatedDuration,
          goalBadge: getGoalBadge(task.goalId),
          pushToCalendar: task.pushToCalendar,
          reminderEnabled: task.reminder?.enabled,
          reminderConfig: task.reminder,
          isCompleted: completedOnDate,
          status: completedOnDate
            ? 'completed'
            : skippedOnDate
            ? 'skipped'
            : isTaskRepeating(task)
            ? 'pending'
            : task.status,
          sourceTask: task
        };
      })
    ].sort((a, b) => a.timeMinutes - b.timeMinutes);
  }, [activeDayDate, tasks, dayEvents, routines, dayClassifications]);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-7xl mx-auto w-full font-sans">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center space-x-2">
            <CalendarIcon className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight uppercase font-mono">
              CALENDAR VIEW (GOOGLE CALENDAR-STYLE INTERFACE)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            FR-7 Specification &bull; Time-blocked visual scheduling with bi-directional synchronization &bull; Click any day to inspect full agenda
          </p>
        </div>

        {/* Sync Controls & Horizon Toggles */}
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
          <button
            onClick={() => setSyncEnabled(!syncEnabled)}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-bold border transition-all ${
              syncEnabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700'
                : 'bg-slate-100 text-slate-500 border-slate-300 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncEnabled ? 'animate-spin-once' : ''}`} />
            <span>Sync: {syncEnabled ? '[⇄ 2-Way ON]' : '[⇄ 2-Way OFF]'}</span>
          </button>

          <button
            onClick={() => setShowSyncDrawer(!showSyncDrawer)}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800"
          >
            {showSyncDrawer ? 'Hide Sync Console' : 'Open Sync Console'}
          </button>

          <button
            onClick={() => onOpenAddTask()}
            className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm font-sans"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Task</span>
          </button>
          <button
            onClick={() => onOpenAddEvent()}
            className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 shadow-sm font-sans"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Event</span>
          </button>
        </div>
      </div>

      {/* Navigation Toolbar (Dynamic Month / Year / Week Navigation) */}
      <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm mb-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Month & Year Stepper */}
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              onClick={handlePrevMonth}
              className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleGoToToday}
              className="px-2.5 py-0.5 rounded font-bold text-[11px] hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400"
              title="Jump to Today / Baseline"
            >
              Today
            </button>
            <button
              onClick={handleNextMonth}
              className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Month Dropdown */}
          <select
            value={selectedMonth}
            onChange={e => setSelectedMonth(parseInt(e.target.value))}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold"
          >
            {monthNames.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>

          {/* Year Dropdown (supports past and future: 2025 - 2030) */}
          <select
            value={selectedYear}
            onChange={e => setSelectedYear(parseInt(e.target.value))}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold font-mono"
          >
            {[2025, 2026, 2027, 2028, 2029, 2030].map(y => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setSelectedYear(now.getFullYear());
              setSelectedMonth(now.getMonth());
              setWeekOffset(0);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-bold hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
            title="Jump to current month & week"
          >
            Today
          </button>

          <span className="font-mono text-slate-400 text-xs pl-1">
            {monthNames[selectedMonth]} {selectedYear}
          </span>
        </div>

        {/* View Mode Tabs (Month Grid, Week Strip, Wireframe 5-Day) */}
        <div className="flex items-center space-x-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 bg-slate-100 dark:bg-slate-800">
            <button
              onClick={() => setCalendarViewMode('month_grid')}
              className={`flex items-center space-x-1 px-3 py-1 rounded-md font-semibold transition-all ${
                calendarViewMode === 'month_grid'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Full Month Grid</span>
            </button>
            <button
              onClick={() => setCalendarViewMode('week_strip')}
              className={`flex items-center space-x-1 px-3 py-1 rounded-md font-semibold transition-all ${
                calendarViewMode === 'week_strip'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Week View</span>
            </button>
            <button
              onClick={() => setCalendarViewMode('wireframe_5day')}
              className={`flex items-center space-x-1 px-3 py-1 rounded-md font-semibold transition-all ${
                calendarViewMode === 'wireframe_5day'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>5-Day Wireframe</span>
            </button>
          </div>

          {/* Time Format Toggle (12h vs 24h) */}
          <div className="flex items-center space-x-1 border-l border-slate-200 dark:border-slate-800 pl-2">
            <button
              onClick={() => setUse12HourFormat(!use12HourFormat)}
              className="px-2 py-1 rounded text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
            >
              {use12HourFormat ? '12H (AM/PM)' : '24H'}
            </button>
          </div>
        </div>
      </div>

      {/* VIEW 1: FULL MONTH GRID (Dynamic for Any Month/Year) */}
      {calendarViewMode === 'month_grid' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden font-sans">
          {/* Day Headers (Sun - Sat) */}
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-center font-bold text-xs py-2 text-slate-700 dark:text-slate-300">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, idx) => (
              <div key={d} className={idx === 0 ? 'text-rose-600 dark:text-rose-400' : ''}>
                {d}
              </div>
            ))}
          </div>

          {/* Month Day Cells (35 or 42 grid cells) */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 dark:divide-slate-800 min-h-[500px]">
            {monthGridDays.map((cell, idx) => {
              const dayType = getDayType(cell.dateStr);
              const dateTasks = getTasksForDate(cell.dateStr);
              const dateEvents = getDayEventsForDate(cell.dateStr);
              const dateRoutines = getRoutinesForDate(cell.dateStr);
              const totalItems = dateTasks.length + dateEvents.length + dateRoutines.length;

              const badgeColor =
                dayType === 'workday'
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300'
                  : dayType === 'partial'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                  : 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300';
              const badgeLetter = dayType === 'workday' ? 'W' : dayType === 'partial' ? 'P' : 'H';

              const isSunday = cell.dayOfWeek === 0;
              const isToday = cell.dateStr === todayStr;
              const allocatedMins = getDateAllocatedMinutes(cell.dateStr, dayType, tasks, routines, dayEvents);
              const allocPct = Math.round((allocatedMins / 1440) * 1000) / 10;

              return (
                <div
                  key={cell.dateStr + '-' + idx}
                  onClick={() => setActiveDayDate(cell.dateStr)}
                  className={`p-2 min-h-[95px] flex flex-col justify-between cursor-pointer transition-all hover:bg-blue-50/50 dark:hover:bg-slate-800/60 group ${
                    isToday
                      ? 'bg-teal-50/90 dark:bg-teal-950/50 ring-2 ring-inset ring-teal-500 dark:ring-teal-400'
                      : !cell.isCurrentMonth
                      ? 'bg-slate-50/50 dark:bg-slate-950/40 text-slate-400 dark:text-slate-600'
                      : dayType === 'holiday'
                      ? 'bg-rose-50/20 dark:bg-rose-950/10'
                      : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1">
                      <span
                        className={`text-xs font-bold rounded-full min-w-[1.25rem] h-5 px-1 flex items-center justify-center ${
                          isToday
                            ? 'bg-teal-600 text-white font-extrabold shadow-sm'
                            : isSunday
                            ? 'text-rose-600 font-extrabold'
                            : cell.isCurrentMonth
                            ? 'text-slate-800 dark:text-slate-200'
                            : 'text-slate-400'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {isToday && (
                        <span className="text-[9px] font-mono font-extrabold uppercase px-1 py-0.2 rounded bg-teal-600 text-white">
                          Today
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={e => cycleDayType(cell.dateStr, e)}
                      title={`Day Type: ${dayType}. Click to cycle.`}
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.2 rounded ${badgeColor} hover:ring-1 hover:ring-slate-400`}
                    >
                      [{badgeLetter}]
                    </button>
                  </div>

                  {/* Count & 24h Allocation Summary (Click cell for full detail) */}
                  <div className="my-1.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className={`px-1.5 py-0.5 rounded border ${
                        dateTasks.length > 0
                          ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                          : 'bg-slate-50 text-slate-400 dark:bg-slate-800/50 dark:text-slate-500 border-slate-200 dark:border-slate-800'
                      }`}>
                        {dateTasks.length} {dateTasks.length === 1 ? 'task' : 'tasks'}
                      </span>
                      {(dateEvents.length > 0 || dateRoutines.length > 0) && (
                        <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">
                          +{dateEvents.length + dateRoutines.length} E/R
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between text-[9px] font-mono">
                        <span className="text-slate-500 dark:text-slate-400">24h Alloc</span>
                        <span className={`font-bold ${
                          allocPct > 100
                            ? 'text-rose-600 dark:text-rose-400'
                            : allocPct >= 60
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}>
                          {allocPct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            allocPct > 100
                              ? 'bg-rose-500'
                              : allocPct >= 60
                              ? 'bg-emerald-500'
                              : 'bg-blue-500'
                          }`}
                          style={{ width: `${Math.min(100, allocPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Hover prompt to open day agenda */}
                  <div className="text-[9px] text-blue-600 dark:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity font-bold">
                    {totalItems > 0 ? 'Click for details →' : 'Click to view/add →'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: WEEK STRIP VIEW (7-Day Dynamic Columns with Prev/Next Week) */}
      {calendarViewMode === 'week_strip' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-xs">
            <button
              onClick={() => setWeekOffset(weekOffset - 1)}
              className="flex items-center space-x-1 px-3 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous Week</span>
            </button>
            <span className="font-bold text-slate-800 dark:text-slate-200 font-sans">
              Week of {weekStripDays[0]?.displayDate} &mdash; {weekStripDays[6]?.displayDate}
            </span>
            <button
              onClick={() => setWeekOffset(weekOffset + 1)}
              className="flex items-center space-x-1 px-3 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100"
            >
              <span>Next Week</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden font-mono text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
              {weekStripDays.map(d => {
                const dayType = getDayType(d.dateStr);
                const badgeLetter = dayType === 'workday' ? '[W]' : dayType === 'partial' ? '[P]' : '[H]';
                const isToday = d.dateStr === todayStr;

                return (
                  <div
                    key={d.dateStr}
                    onClick={() => setActiveDayDate(d.dateStr)}
                    className={`p-3 cursor-pointer hover:bg-blue-50/40 dark:hover:bg-slate-800/50 transition-colors ${
                      isToday ? 'bg-teal-50/90 dark:bg-teal-950/50 ring-2 ring-inset ring-teal-500' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-bold text-sm ${
                          isToday ? 'text-teal-700 dark:text-teal-300' : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {d.dayName} {isToday && <span className="text-[9px] uppercase px-1 py-0.5 rounded bg-teal-600 text-white ml-1">Today</span>}
                      </span>
                      <button
                        type="button"
                        onClick={e => cycleDayType(d.dateStr, e)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          dayType === 'workday'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300'
                            : dayType === 'partial'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                        }`}
                      >
                        {badgeLetter}
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-500 font-sans mt-0.5">{d.displayDate}</div>
                  </div>
                );
              })}
            </div>

            {/* Week Columns Content */}
            <div className="grid grid-cols-1 sm:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 min-h-[220px] bg-slate-50/20 dark:bg-slate-900">
              {weekStripDays.map(d => {
                const dateTasks = getTasksForDate(d.dateStr);
                const dateEvents = getDayEventsForDate(d.dateStr);
                const dateRoutines = getRoutinesForDate(d.dateStr);
                const dayType = getDayType(d.dateStr);
                const allocatedMins = getDateAllocatedMinutes(d.dateStr, dayType, tasks, routines, dayEvents);
                const allocPct = Math.round((allocatedMins / 1440) * 1000) / 10;

                return (
                  <div
                    key={'week-col-' + d.dateStr}
                    onClick={() => setActiveDayDate(d.dateStr)}
                    className="p-3 space-y-2.5 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      {dayType === 'holiday' && (
                        <div className="p-1.5 bg-rose-50 dark:bg-rose-950/40 rounded border border-rose-200 dark:border-rose-900 text-center font-bold text-rose-700 dark:text-rose-300 font-sans text-[11px]">
                          Holiday
                        </div>
                      )}

                      <div className="p-2 rounded-lg bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-center">
                        <div className="text-lg font-extrabold text-blue-800 dark:text-blue-300">
                          {dateTasks.length}
                        </div>
                        <div className="text-[10px] font-sans font-semibold text-blue-700 dark:text-blue-400">
                          {dateTasks.length === 1 ? 'Task Scheduled' : 'Tasks Scheduled'}
                        </div>
                      </div>

                      {(dateEvents.length > 0 || dateRoutines.length > 0) && (
                        <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-slate-600 dark:text-slate-400">
                          {dateEvents.length > 0 && <span>📅 {dateEvents.length}</span>}
                          {dateRoutines.length > 0 && <span>🔁 {dateRoutines.length}</span>}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-slate-500">24h Alloc</span>
                        <span className={`font-bold ${
                          allocPct > 100
                            ? 'text-rose-600 dark:text-rose-400'
                            : allocPct >= 60
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}>
                          {allocPct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 text-right font-mono">
                        {formatMinutesDuration(allocatedMins)} / 24h
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            allocPct > 100
                              ? 'bg-rose-500'
                              : allocPct >= 60
                              ? 'bg-emerald-500'
                              : 'bg-blue-500'
                          }`}
                          style={{ width: `${Math.min(100, allocPct)}%` }}
                        />
                      </div>
                      <div className="text-[9px] text-center text-blue-600 dark:text-blue-400 font-bold pt-1">
                        Click for details &rarr;
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: WIREFRAME 5-DAY VIEW (27 Nov - 01 Dec 2026) */}
      {calendarViewMode === 'wireframe_5day' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden font-mono text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            {wireframeDays.map(d => {
              const dayType = getDayType(d.dateStr);
              const badgeLetter = dayType === 'workday' ? '[W]' : dayType === 'partial' ? '[P]' : '[H]';

              return (
                <div
                  key={d.dateStr}
                  onClick={() => setActiveDayDate(d.dateStr)}
                  className="p-3 text-center sm:text-left cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between sm:justify-start sm:space-x-2">
                    <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                      {d.dayName}
                    </span>
                    <button
                      type="button"
                      onClick={e => cycleDayType(d.dateStr, e)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        dayType === 'workday'
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300'
                          : dayType === 'partial'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                      }`}
                    >
                      {badgeLetter}
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-500 font-sans mt-0.5">{d.displayDate}</div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 min-h-[420px] bg-slate-50/30 dark:bg-slate-900">
            {wireframeDays.map(d => {
              const dateTasks = getTasksForDate(d.dateStr);
              const dateEvents = getDayEventsForDate(d.dateStr);
              const dateRoutines = getRoutinesForDate(d.dateStr);
              const dayType = getDayType(d.dateStr);

              const unifiedSchedule = [
                ...dateEvents.map(evt => ({
                  id: 'evt-' + evt.id,
                  kind: 'event' as const,
                  title: evt.title.replace(/^\d\d:\d\d\s*/, ''),
                  timeStr: evt.time,
                  timeMinutes: parseTimeToMinutes(evt.time),
                  duration: evt.duration,
                  repeat: evt.repeat
                })),
                ...dateRoutines.map(routine => ({
                  id: 'rout-' + routine.id,
                  kind: 'routine' as const,
                  title: routine.name,
                  timeStr: routine.time || '07:00',
                  timeMinutes: parseTimeToMinutes(routine.time || '07:00'),
                  duration: routine.defaultDuration,
                  goalBadge: getGoalBadge(routine.goalId),
                  repeat: routine.frequency
                })),
                ...dateTasks.map(task => {
                  const rawTime = task.sdt ? (task.sdt.split(' ')[1] || task.sdt.split('T')[1] || '10:00') : '10:00';
                  return {
                    id: 'task-' + task.id,
                    kind: 'task' as const,
                    title: task.title,
                    timeStr: rawTime,
                    timeMinutes: parseTimeToMinutes(task.sdt || rawTime),
                    duration: task.estimatedDuration,
                    goalBadge: getGoalBadge(task.goalId),
                    pushToCalendar: task.pushToCalendar,
                    reminderEnabled: task.reminder?.enabled,
                    isCompleted: isTaskCompletedOnDate(task, d.dateStr)
                  };
                })
              ].sort((a, b) => a.timeMinutes - b.timeMinutes);

              return (
                <div
                  key={'col-' + d.dateStr}
                  onClick={() => setActiveDayDate(d.dateStr)}
                  className="p-2.5 space-y-2.5 cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  {dayType === 'holiday' && (
                    <div className="p-2 bg-rose-50 dark:bg-rose-950/40 rounded border border-rose-200 dark:border-rose-900/60 text-center font-bold text-rose-700 dark:text-rose-300 font-sans text-xs">
                      [HOLIDAY] Off-Day
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {unifiedSchedule.map(item => {
                      const formattedTime = formatTimeDisplay(item.timeStr);

                      if (item.kind === 'event') {
                        return (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-sm hover:border-emerald-500 transition-all"
                          >
                            <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 font-bold text-[11px]">
                              <span>{formattedTime}</span>
                              <span className="text-[9px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.2 rounded uppercase">
                                Event
                              </span>
                            </div>
                            <div className="font-sans font-bold text-slate-800 dark:text-slate-100 mt-1">
                              {item.title}
                            </div>
                            <div className="text-[10px] text-slate-500 font-sans mt-0.5">
                              Duration: {item.duration}m {item.repeat && item.repeat !== 'none' && `• ${item.repeat}`}
                            </div>
                          </div>
                        );
                      }

                      if (item.kind === 'routine') {
                        return (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50/70 dark:bg-purple-950/30 shadow-sm"
                          >
                            <div className="flex items-center justify-between text-[11px] font-bold text-purple-700 dark:text-purple-300">
                              <span>{formattedTime}</span>
                              <span className="text-[9px] font-mono uppercase font-bold bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 px-1 py-0.2 rounded">
                                Routine
                              </span>
                            </div>
                            <div className="font-sans font-bold text-slate-900 dark:text-white mt-1">
                              {item.title}
                            </div>
                            <div className="flex items-center justify-between mt-1 text-[10px] text-slate-500 font-sans">
                              <span>({item.duration}m)</span>
                              {item.goalBadge && (
                                <span className="font-mono font-bold text-purple-600 dark:text-purple-400 bg-purple-100 dark:bg-purple-900/60 px-1.5 py-0.2 rounded border border-purple-300 dark:border-purple-700">
                                  [{item.goalBadge}]
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={item.id}
                          className={`p-2.5 rounded-lg border shadow-sm ${
                            item.isCompleted
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="text-slate-700 dark:text-slate-300">{formattedTime}</span>
                            <div className="flex items-center space-x-1">
                              {item.pushToCalendar && <span className="text-emerald-600">⇄</span>}
                              {item.reminderEnabled && <span className="text-amber-500">⏰</span>}
                            </div>
                          </div>
                          <div className="font-sans font-bold text-slate-900 dark:text-white mt-1">
                            {item.title}
                          </div>
                          <div className="flex items-center justify-between mt-1 text-[10px] text-slate-500 font-sans">
                            <span>({item.duration}m)</span>
                            {item.goalBadge && (
                              <span className="font-mono font-bold text-blue-600 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                                [{item.goalBadge}]
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Legend Row */}
      <div className="bg-slate-50 dark:bg-slate-800/80 p-3 mt-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
        <div>
          <strong>Legend:</strong> [W]=Workday &nbsp; [P]=Partial Day &nbsp; [H]=Holiday &nbsp; 🔁=Routine &nbsp; ⇄=2-Way Sync &nbsp; ⏰=Reminder &bull; Click any day cell or header to open day agenda.
        </div>
        <span className="text-slate-500 font-sans">
          All timeline entries sorted chronologically from morning to evening.
        </span>
      </div>

      {/* MODAL: INTERACTIVE DAY AGENDA INSPECTOR */}
      {activeDayDate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl my-8 overflow-hidden font-sans">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Day Agenda & Schedule Inspector
                  </h3>
                  <div className="flex items-center space-x-2 text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                    <span>{activeDayDate}</span>
                    <span>&bull;</span>
                    <button
                      onClick={() => cycleDayType(activeDayDate)}
                      className={`px-2 py-0.5 rounded font-bold uppercase transition-all ${
                        getDayType(activeDayDate) === 'workday'
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                          : getDayType(activeDayDate) === 'partial'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-200'
                      }`}
                      title="Click to toggle Workday / Partial / Holiday"
                    >
                      [{getDayType(activeDayDate)}] &bull; Toggle
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    const d = activeDayDate;
                    setActiveDayDate(null);
                    onOpenAddTask(d);
                  }}
                  className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Task on this Day</span>
                </button>
                <button
                  onClick={() => {
                    const d = activeDayDate;
                    setActiveDayDate(null);
                    onOpenAddEvent(d);
                  }}
                  className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Event</span>
                </button>
                <button
                  onClick={() => setActiveDayDate(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body: Chronological List of Events, Routines, Tasks */}
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {getDayType(activeDayDate) === 'holiday' && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-lg border border-rose-200 dark:border-rose-900 flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-rose-700 dark:text-rose-300 font-bold text-xs">
                    <Tag className="w-4 h-4" />
                    <span>This day is marked as a Holiday (Non-working day). Tasks will roll over automatically unless completed.</span>
                  </div>
                </div>
              )}

              {activeDaySchedule.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  <CalendarDays className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    No tasks, events, or routines scheduled for {activeDayDate}.
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Use the buttons above to schedule a task or event on this date.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 font-mono text-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-sans mb-1 flex items-center justify-between">
                    <span>Chronological Timeline &bull; {activeDaySchedule.length} Scheduled Items</span>
                    {activeDayDate < todayStr && (
                      <span className="inline-flex items-center space-x-1 text-[10px] font-semibold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded normal-case">
                        <Lock className="w-3 h-3" />
                        <span>Past Date (Locked)</span>
                      </span>
                    )}
                  </div>

                  {activeDaySchedule.map(item => {
                    const timeBoth = formatTimeWithBoth(item.timeStr);
                    const canEditOnThisDay = activeDayDate >= todayStr;

                    if (item.kind === 'event') {
                      return (
                        <div
                          key={item.id}
                          className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-800 flex items-start justify-between"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center space-x-2 text-emerald-700 dark:text-emerald-400 font-bold">
                              <span>🕒 {timeBoth}</span>
                              <span className="text-[9px] bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 px-1.5 py-0.2 rounded uppercase">
                                Event
                              </span>
                              {item.repeat && item.repeat !== 'none' && (
                                <span className="text-[9px] bg-emerald-200 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100 px-1.5 py-0.2 rounded capitalize">
                                  🔁 {item.repeat}
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white font-sans">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500 font-sans">
                              Duration: {item.duration} minutes
                            </div>
                          </div>
                          {canEditOnThisDay && !item.sourceEvent.isPastSnapshot && (
                            <button
                              onClick={() => setEditingEvent(item.sourceEvent)}
                              className="p-1.5 rounded text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
                              title="Edit Event"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    }

                    if (item.kind === 'routine') {
                      return (
                        <div
                          key={item.id}
                          className="p-3 bg-purple-50/60 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-800 flex items-start justify-between"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center space-x-2 text-purple-700 dark:text-purple-300 font-bold">
                              <span>🕒 {timeBoth}</span>
                              <span className="text-[9px] bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 px-1.5 py-0.2 rounded uppercase">
                                Routine Master
                              </span>
                              <span className="text-[9px] text-slate-500 font-sans">
                                ({item.repeat})
                              </span>
                            </div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white font-sans flex items-center space-x-2">
                              <span className={item.isCompleted ? 'line-through opacity-70' : ''}>{item.title}</span>
                              {item.isCompleted && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                  completed
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 font-sans flex items-center space-x-2">
                              <span>Duration: {item.duration} mins</span>
                              {item.goalBadge && (
                                <span className="font-mono text-purple-600 dark:text-purple-400 bg-purple-100 dark:bg-purple-900/50 px-1.5 rounded">
                                  [{item.goalBadge}]
                                </span>
                              )}
                            </div>
                          </div>
                          {canEditOnThisDay && !item.sourceRoutine.isPastSnapshot && (
                            <button
                              onClick={() => setEditingRoutine(item.sourceRoutine)}
                              className="p-1.5 rounded text-purple-700 hover:bg-purple-100 dark:text-purple-300 dark:hover:bg-purple-900/40"
                              title="Edit Routine"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    }

                    // Task item
                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-lg border transition-all ${
                          item.isCompleted
                            ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 shadow-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2 text-blue-700 dark:text-blue-300 font-bold">
                            <span>🕒 {timeBoth}</span>
                            <span className="text-[9px] bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 px-1.5 py-0.2 rounded uppercase">
                              Task
                            </span>
                            {item.pushToCalendar && (
                              <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded">
                                ⇄ 2-Way Sync
                              </span>
                            )}
                            {item.reminderEnabled && (
                              <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded flex items-center space-x-1">
                                <Bell className="w-2.5 h-2.5" />
                                <span>Reminder ({item.reminderConfig?.frequency})</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center space-x-2">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded capitalize ${
                                item.isCompleted
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {item.status}
                            </span>
                            {canEditOnThisDay && !item.sourceTask.isPastSnapshot && (
                              <button
                                onClick={() => setEditingTask(item.sourceTask)}
                                className="p-1 rounded text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                                title="Edit Task"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="text-sm font-bold text-slate-900 dark:text-white font-sans mt-1">
                          {item.title}
                        </div>
                        {item.description && (
                          <div className="text-xs text-slate-600 dark:text-slate-300 font-sans mt-0.5">
                            {item.description}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 font-sans mt-1 flex items-center space-x-3">
                          <span>Duration: {item.duration} mins</span>
                          {item.goalBadge && (
                            <span className="font-mono text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 rounded">
                              [{item.goalBadge}]
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-xs">
              <span className="text-slate-500 font-sans">
                Day classification can be modified anytime to rebalance capacity budgets.
              </span>
              <button
                onClick={() => setActiveDayDate(null)}
                className="px-4 py-1.5 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg border border-slate-300 dark:border-slate-600"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* External Calendar Simulator Drawer */}
      {showSyncDrawer && (
        <div className="mt-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md p-5 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
            <div className="flex items-center space-x-2">
              <Share2 className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Two-Way (Bi-Directional) Calendar Synchronization Console (FR-7.3)
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 font-sans">
              Simulate external Google Calendar events mutating or rescheduling in real-time
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left: Synced External Events List */}
            <div>
              <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2 flex items-center justify-between">
                <span>External Google Calendar Events ({externalEvents.length})</span>
                <span className="text-[10px] text-emerald-600 font-normal">Active Sync Mirror</span>
              </h4>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {externalEvents.map(evt => (
                  <div
                    key={evt.id}
                    className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700 flex items-start justify-between"
                  >
                    <div>
                      <span className="font-sans font-bold text-slate-900 dark:text-white block">
                        {evt.title}
                      </span>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {formatTime12Hour(evt.start)} &rarr; {formatTime12Hour(evt.end)}
                      </div>
                      <span className="text-[9px] text-emerald-600 font-bold block mt-0.5">
                        Linked: {evt.syncedWithTaskId || 'External origin'}
                      </span>
                    </div>

                    <div className="flex items-center space-x-1 font-sans">
                      <button
                        onClick={() => {
                          const s = new Date(evt.start);
                          s.setHours(s.getHours() + 1);
                          const e = new Date(evt.end);
                          e.setHours(e.getHours() + 1);
                          simulateExternalEventChange(evt.id, s.toISOString().slice(0, 19), e.toISOString().slice(0, 19));
                        }}
                        className="px-2 py-1 bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-400 rounded text-[10px] font-semibold border border-blue-200 dark:border-blue-800"
                        title="Simulate rescheduling event by +1 hour in external calendar"
                      >
                        Reschedule (+1h)
                      </button>
                      <button
                        onClick={() => simulateExternalEventDelete(evt.id)}
                        className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                        title="Simulate deleting event in Google Calendar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {externalEvents.length === 0 && (
                  <div className="text-center py-6 text-slate-400 font-sans text-xs">
                    No active external calendar events mirrored.
                  </div>
                )}
              </div>

              {/* Add Simulated External Event */}
              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center space-x-2">
                <input
                  type="text"
                  placeholder="Event Title (e.g. Client Demo)"
                  value={newExtTitle}
                  onChange={e => setNewExtTitle(e.target.value)}
                  className="flex-1 px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  value={newExtStart}
                  onChange={e => setNewExtStart(e.target.value)}
                  className="w-36 px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <button
                  onClick={() => {
                    if (!newExtTitle.trim()) return;
                    simulateExternalEventCreate(newExtTitle.trim(), newExtStart, newExtEnd);
                    setNewExtTitle('');
                  }}
                  className="px-3 py-1 bg-emerald-600 text-white rounded text-xs font-semibold hover:bg-emerald-700"
                >
                  Simulate Inbound Push
                </button>
              </div>
            </div>

            {/* Right: Real-time 2-Way Sync Audit Log Stream */}
            <div>
              <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2 flex items-center justify-between">
                <span>Real-Time Bi-Directional Sync Audit Logs</span>
                <span className="text-[10px] text-indigo-600 font-normal">&lt; 3000ms latency</span>
              </h4>

              <div className="space-y-1.5 max-h-64 overflow-y-auto bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px]">
                {syncLogs.slice(0, 10).map(log => (
                  <div key={log.id} className="pb-1.5 border-b border-slate-200/60 dark:border-slate-800 last:border-0">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-mono text-[10px]">{log.timestamp}</span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${
                          log.direction === 'outbound'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                        }`}
                      >
                        {log.direction} &bull; {log.action}
                      </span>
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 font-medium font-sans mt-0.5">
                      {log.details}
                    </div>
                  </div>
                ))}

                {syncLogs.length === 0 && (
                  <div className="text-center py-6 text-slate-400 font-sans text-xs">
                    No sync logs recorded yet. Create or edit a task to observe bi-directional sync.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {editingTask && (
        <EditTaskModal
          isOpen={!!editingTask}
          onClose={() => setEditingTask(null)}
          task={editingTask}
        />
      )}
      {editingRoutine && (
        <EditRoutineModal
          isOpen={!!editingRoutine}
          onClose={() => setEditingRoutine(null)}
          routine={editingRoutine}
        />
      )}
      {editingEvent && (
        <EditEventModal
          isOpen={!!editingEvent}
          onClose={() => setEditingEvent(null)}
          event={editingEvent}
        />
      )}
    </div>
  );
};
