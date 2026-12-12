import React, { useMemo, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayType } from '../../types';
import { getDaysInMonth, getTodayDateStr, isDefaultHolidayDate, resolveDayType } from '../../utils/dateUtils';
import { Calendar, Check, ChevronLeft, ChevronRight, ShieldCheck, Sun } from 'lucide-react';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const CalendarBuildView: React.FC = () => {
  const { dayClassifications, setDayClassification } = usePlanner();

  const todayStr = getTodayDateStr();
  const [selectedMonth, setSelectedMonth] = useState<string>(() => todayStr.slice(0, 7));
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [lastClickedDate, setLastClickedDate] = useState<string | null>(null);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string>('');

  const { year, monthZeroIndexed, daysInMonth, startDayOfWeek, monthLabel } = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-');
    const y = parseInt(yStr, 10) || new Date().getFullYear();
    const mZero = Math.max(0, Math.min(11, (parseInt(mStr, 10) || 1) - 1));
    const days = getDaysInMonth(y, mZero);
    const firstDow = new Date(y, mZero, 1).getDay(); // 0=Sun..6=Sat
    const monStartOffset = (firstDow + 6) % 7; // 0=Mon..6=Sun
    return {
      year: y,
      monthZeroIndexed: mZero,
      daysInMonth: days,
      startDayOfWeek: monStartOffset,
      monthLabel: `${MONTH_NAMES[mZero]} ${y}`
    };
  }, [selectedMonth]);

  const monthDateStrings = useMemo(() => {
    const mm = String(monthZeroIndexed + 1).padStart(2, '0');
    return Array.from({ length: daysInMonth }, (_, i) => `${year}-${mm}-${String(i + 1).padStart(2, '0')}`);
  }, [year, monthZeroIndexed, daysInMonth]);

  const stepMonth = (delta: number) => {
    const d = new Date(year, monthZeroIndexed + delta, 1);
    const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setSelectedMonth(next);
    setSelectedDates([]);
    setLastClickedDate(null);
  };

  const toggleDateSelection = (dateStr: string, shiftKey: boolean) => {
    if (shiftKey && lastClickedDate && lastClickedDate.slice(0, 7) === selectedMonth) {
      const startIdx = monthDateStrings.indexOf(lastClickedDate);
      const endIdx = monthDateStrings.indexOf(dateStr);
      if (startIdx !== -1 && endIdx !== -1) {
        const [lo, hi] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        const range = monthDateStrings.slice(lo, hi + 1);
        setSelectedDates(prev => Array.from(new Set([...prev, ...range])));
        setLastClickedDate(dateStr);
        return;
      }
    }

    setSelectedDates(prev =>
      prev.includes(dateStr) ? prev.filter(d => d !== dateStr) : [...prev, dateStr]
    );
    setLastClickedDate(dateStr);
  };

  const applyTypeToSelected = (type: DayType) => {
    if (selectedDates.length === 0) return;
    setDayClassification(selectedDates, type);
    setSaveSuccessMessage(
      `Updated ${selectedDates.length} date(s) to [${type.toUpperCase()}]. Repeating weekday/holiday tasks & budget updated.`
    );
    setSelectedDates([]);
    window.setTimeout(() => setSaveSuccessMessage(''), 4000);
  };

  const applyDefaultSundaysAnd2nd4thSaturdays = () => {
    const holidays: string[] = [];
    const workdays: string[] = [];

    for (const dStr of monthDateStrings) {
      if (isDefaultHolidayDate(dStr)) {
        holidays.push(dStr);
      } else {
        workdays.push(dStr);
      }
    }

    setDayClassification(holidays, 'holiday');
    setDayClassification(workdays, 'workday');
    setSelectedDates([]);
    setSaveSuccessMessage(
      `Applied default holidays for ${monthLabel}: All Sundays + 2nd & 4th Saturdays marked as Holiday [H].`
    );
    window.setTimeout(() => setSaveSuccessMessage(''), 4500);
  };

  const cycleDayTypeForDate = (e: React.MouseEvent, dateStr: string) => {
    e.stopPropagation();
    const current = resolveDayType(dateStr, dayClassifications);
    const next: DayType = current === 'workday' ? 'holiday' : current === 'holiday' ? 'partial' : 'workday';
    setDayClassification([dateStr], next);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-5xl mx-auto w-full font-sans">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center space-x-2">
            <Calendar className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Month View (Build) — Define Day Types &amp; Holidays
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Sundays &amp; 2nd/4th Saturdays default to Holiday [H]. Click or Shift+Click multiple dates to bulk-mark Holidays or Workdays.
          </p>
        </div>

        <div className="flex items-center space-x-1.5 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm font-mono text-xs">
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            title="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="month"
            value={selectedMonth}
            onChange={e => {
              if (e.target.value) {
                setSelectedMonth(e.target.value);
                setSelectedDates([]);
                setLastClickedDate(null);
              }
            }}
            className="bg-transparent font-bold text-indigo-600 dark:text-indigo-400 focus:outline-none cursor-pointer"
          />
          <button
            type="button"
            onClick={() => stepMonth(1)}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            title="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Builder Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden font-mono text-xs">
        {/* Top Action Bar */}
        <div className="bg-slate-50 dark:bg-slate-800/80 px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">
            {monthLabel} &bull; Day Type Builder
          </span>
          <div className="flex flex-wrap items-center gap-2 font-sans">
            <button
              type="button"
              onClick={applyDefaultSundaysAnd2nd4thSaturdays}
              className="flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 transition-colors"
              title="Reset month so all Sundays and 2nd & 4th Saturdays are Holidays and all other days are Workdays"
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span>Default Holidays (Sun + 2nd/4th Sat)</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedDates(monthDateStrings.filter(d => resolveDayType(d, dayClassifications) !== 'holiday'))}
              className="px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded border border-slate-200 dark:border-slate-700"
            >
              Select Workdays
            </button>
            <button
              type="button"
              onClick={() => setSelectedDates([])}
              className="text-xs text-slate-400 hover:text-slate-600 px-2 py-1"
            >
              Clear ({selectedDates.length})
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Multi-select Bulk Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/70 p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-sans">
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <span className="font-semibold">Selected:</span>{' '}
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {selectedDates.length} date(s)
              </span>
              <span className="text-[11px] text-slate-500 ml-2">
                (Click dates or Shift+Click a range to select multiple at once)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedDates.length === 0}
                onClick={() => applyTypeToSelected('holiday')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white shadow-sm transition-colors"
              >
                Mark Selected Holiday [H]
              </button>
              <button
                type="button"
                disabled={selectedDates.length === 0}
                onClick={() => applyTypeToSelected('workday')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white shadow-sm transition-colors"
              >
                Mark Selected Workday [W]
              </button>
              <button
                type="button"
                disabled={selectedDates.length === 0}
                onClick={() => applyTypeToSelected('partial')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white shadow-sm transition-colors"
              >
                Mark Partial [P]
              </button>
            </div>
          </div>

          {saveSuccessMessage && (
            <div className="flex items-center space-x-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-sans font-semibold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{saveSuccessMessage}</span>
            </div>
          )}

          {/* 7-Day Grid */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="grid grid-cols-7 bg-slate-100 dark:bg-slate-800 text-center font-bold text-slate-600 dark:text-slate-300 py-2 border-b border-slate-200 dark:border-slate-800">
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat <span className="text-[10px] text-rose-500">(2nd/4th H)</span></span>
              <span className="text-rose-600 dark:text-rose-400">Sun [Holiday]</span>
            </div>

            <div className="grid grid-cols-7 gap-1 p-2 bg-slate-50/50 dark:bg-slate-900">
              {Array.from({ length: startDayOfWeek }).map((_, i) => (
                <div key={'empty-' + i} className="h-16 bg-slate-100/40 dark:bg-slate-800/40 rounded-md border border-transparent" />
              ))}

              {monthDateStrings.map((dateStr, idx) => {
                const dayNum = idx + 1;
                const isSelected = selectedDates.includes(dateStr);
                const isToday = dateStr === todayStr;
                const existingType = resolveDayType(dateStr, dayClassifications);

                return (
                  <div
                    key={dateStr}
                    onClick={e => toggleDateSelection(dateStr, e.shiftKey)}
                    className={`h-16 p-1.5 rounded-md border text-left flex flex-col justify-between transition-all cursor-pointer relative select-none ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 font-bold ring-2 ring-indigo-400'
                        : isToday
                        ? 'border-teal-500 bg-teal-50/90 dark:bg-teal-950/50 text-teal-900 dark:text-teal-100 ring-2 ring-teal-500'
                        : existingType === 'holiday'
                        ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 text-slate-800 dark:text-slate-200 hover:border-rose-400'
                        : existingType === 'partial'
                        ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 text-slate-800 dark:text-slate-200 hover:border-amber-400'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 hover:border-slate-400 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-1">
                        <span
                          className={`text-xs font-mono ${
                            isToday
                              ? 'px-1 rounded bg-teal-600 text-white font-bold'
                              : existingType === 'holiday'
                              ? 'text-rose-600 dark:text-rose-400 font-bold'
                              : ''
                          }`}
                        >
                          {isSelected ? `[${dayNum}]` : dayNum}
                        </span>
                        {isToday && (
                          <span className="text-[9px] font-mono font-bold uppercase text-teal-700 dark:text-teal-300">
                            Today
                          </span>
                        )}
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                    </div>

                    <button
                      type="button"
                      onClick={e => cycleDayTypeForDate(e, dateStr)}
                      title={`Currently [${existingType.toUpperCase()}]. Click to cycle directly.`}
                      className={`text-[9px] px-1.5 py-0.5 rounded font-sans uppercase font-bold self-start border transition-transform hover:scale-105 ${
                        existingType === 'workday'
                          ? 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900 dark:text-blue-200 dark:border-blue-800'
                          : existingType === 'holiday'
                          ? 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900 dark:text-rose-200 dark:border-rose-800'
                          : 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900 dark:text-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {existingType === 'workday' ? '[W] Workday' : existingType === 'holiday' ? '[H] Holiday' : '[P] Partial'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
