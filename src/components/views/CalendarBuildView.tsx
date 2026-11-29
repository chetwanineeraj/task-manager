import React, { useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayType } from '../../types';
import { Calendar, Check, ShieldCheck, Sun, RotateCcw } from 'lucide-react';

export const CalendarBuildView: React.FC = () => {
  const { dayClassifications, setDayClassification } = usePlanner();

  const [selectedMonth, setSelectedMonth] = useState<string>('2027-01'); // Jan 27 default matching wireframe
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [chosenType, setChosenType] = useState<DayType>('holiday');
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string>('');

  // Jan 2027 days: Jan 1 2027 was a Friday
  // Days in month = 31
  const daysInJan = 31;
  const startDayOfWeek = 4; // Friday (0 = Mon, 1 = Tue, 2 = Wed, 3 = Thu, 4 = Fri, 5 = Sat, 6 = Sun)

  const toggleDateSelection = (dateStr: string) => {
    setSelectedDates(prev =>
      prev.includes(dateStr) ? prev.filter(d => d !== dateStr) : [...prev, dateStr]
    );
  };

  const handleConfirmAndSave = () => {
    if (selectedDates.length === 0) return;
    setDayClassification(selectedDates, chosenType);
    setSaveSuccessMessage(
      `Successfully labeled ${selectedDates.length} date(s) as [${chosenType.toUpperCase()}].`
    );
    setSelectedDates([]);
    setTimeout(() => setSaveSuccessMessage(''), 4000);
  };

  // User requested: "random days are marked holidays whereas it should be sunday only and edit option for others"
  const setSundaysAsHolidaysOnly = () => {
    const holidays: string[] = [];
    const workdays: string[] = [];

    for (let day = 1; day <= daysInJan; day++) {
      const d = new Date(2027, 0, day);
      const dStr = `2027-01-${String(day).padStart(2, '0')}`;
      if (d.getDay() === 0) {
        // Sunday
        holidays.push(dStr);
      } else {
        workdays.push(dStr);
      }
    }

    setDayClassification(holidays, 'holiday');
    setDayClassification(workdays, 'workday');
    setSelectedDates([]);
    setSaveSuccessMessage('Updated Jan 2027: Sundays only marked as Holidays [H]. All Mon-Sat dates set to Workdays [W].');
    setTimeout(() => setSaveSuccessMessage(''), 4500);
  };

  // Direct single-click cycle to edit any individual date
  const cycleDayTypeForDate = (e: React.MouseEvent, dateStr: string) => {
    e.stopPropagation();
    const current = dayClassifications[dateStr] || 'workday';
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
              Month View (Build) — Define Day Types & Holidays
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            FR-6: Interactive calendar for Workday [W], Holiday [H], and Partial Day [P] visual tagging
          </p>
        </div>

        <div className="flex items-center space-x-2 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm font-mono text-xs">
          <span className="text-slate-500 font-semibold">MONTH:</span>
          <select
            value={selectedMonth}
            onChange={e => setSelectedMonth(e.target.value)}
            className="bg-transparent font-bold text-indigo-600 dark:text-indigo-400 focus:outline-none cursor-pointer"
          >
            <option value="2027-01">Jan. 27</option>
            <option value="2026-11">Nov. 26</option>
            <option value="2026-12">Dec. 26</option>
          </select>
        </div>
      </div>

      {/* Main Builder Card matching Wireframe 6 */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden font-mono text-xs">
        {/* Banner with One-Click Sunday Holidays Button */}
        <div className="bg-slate-50 dark:bg-slate-800/80 px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-slate-800 dark:text-slate-200">
            MONTH VIEW (BUILD) — DEFINE DAY TYPES & HOLIDAYS [ Jan. 27 ]
          </span>
          <div className="flex items-center space-x-2 font-sans">
            <button
              onClick={setSundaysAsHolidaysOnly}
              className="flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 transition-colors"
              title="Set Sundays as holidays and all other days as workdays"
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span>Set Sundays Only as Holidays</span>
            </button>
            <button
              onClick={() => setSelectedDates([])}
              className="text-xs text-slate-400 hover:text-slate-600 px-2 py-1"
            >
              Clear Selection
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* SECTION 1: Interactive Monthly Calendar Grid */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Monthly Calendar Grid &bull; Click cell to select &bull; Click [W]/[H]/[P] badge to directly cycle type
              </span>
              <span className="text-[11px] text-slate-500 font-sans">
                Sundays default to [H] Holiday
              </span>
            </div>

            {/* 7-Day Grid */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="grid grid-cols-7 bg-slate-100 dark:bg-slate-800 text-center font-bold text-slate-600 dark:text-slate-300 py-2 border-b border-slate-200 dark:border-slate-800">
                <span>Mon</span>
                <span>Tue</span>
                <span>Wed</span>
                <span>Thu</span>
                <span>Fri</span>
                <span>Sat</span>
                <span className="text-rose-600 dark:text-rose-400">Sun [Holiday]</span>
              </div>

              <div className="grid grid-cols-7 gap-1 p-2 bg-slate-50/50 dark:bg-slate-900">
                {/* Empty prefix cells for Friday Jan 1 */}
                {Array.from({ length: startDayOfWeek }).map((_, i) => (
                  <div key={'empty-' + i} className="h-16 bg-slate-100/40 dark:bg-slate-800/40 rounded-md border border-transparent" />
                ))}

                {/* Day Cells 1 to 31 */}
                {Array.from({ length: daysInJan }).map((_, idx) => {
                  const dayNum = idx + 1;
                  const dateStr = `2027-01-${String(dayNum).padStart(2, '0')}`;
                  const isSelected = selectedDates.includes(dateStr);
                  const existingType = dayClassifications[dateStr] || (new Date(2027, 0, dayNum).getDay() === 0 ? 'holiday' : 'workday');

                  return (
                    <div
                      key={dateStr}
                      onClick={() => toggleDateSelection(dateStr)}
                      className={`h-16 p-1.5 rounded-md border text-left flex flex-col justify-between transition-all cursor-pointer relative ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 font-bold ring-2 ring-indigo-400'
                          : existingType === 'holiday'
                          ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 text-slate-800 dark:text-slate-200 hover:border-rose-400'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 hover:border-slate-400 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-mono ${existingType === 'holiday' ? 'text-rose-600 dark:text-rose-400 font-bold' : ''}`}>
                          {isSelected ? `[${dayNum}]` : dayNum}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                      </div>

                      {/* Day Type Badge with Direct Click-to-Cycle */}
                      <button
                        type="button"
                        onClick={(e) => cycleDayTypeForDate(e, dateStr)}
                        title={`Currently [${existingType.toUpperCase()}]. Click to switch type directly.`}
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

            {/* Selection Status & Confirm Button */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-700 dark:text-slate-300">
                <span className="font-bold">Multi-Selected Dates:</span>{' '}
                {selectedDates.length === 0 ? (
                  <span className="italic text-slate-400">None selected (Click any cell or click badge directly)</span>
                ) : (
                  <span>
                    Jan {selectedDates.map(d => parseInt(d.split('-')[2])).sort((a, b) => a - b).join(', ')} ({selectedDates.length} selected)
                  </span>
                )}
              </div>

              <button
                onClick={handleConfirmAndSave}
                disabled={selectedDates.length === 0}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm transition-all font-sans"
              >
                [ Apply & Save Type to Selected ]
              </button>
            </div>

            {saveSuccessMessage && (
              <div className="mt-2 p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 rounded border border-emerald-300 text-xs font-sans font-semibold">
                {saveSuccessMessage}
              </div>
            )}
          </div>

          {/* SECTION 2: Define Selected Day(s) with Type */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 block">
              Tag Selected Date(s) As:
            </span>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center space-x-2 cursor-pointer font-sans text-xs">
                <input
                  type="radio"
                  name="dayTypeChoice"
                  value="workday"
                  checked={chosenType === 'workday'}
                  onChange={() => setChosenType('workday')}
                  className="text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">Workday [W] (Standard working day)</span>
              </label>

              <label className="flex items-center space-x-2 cursor-pointer font-sans text-xs">
                <input
                  type="radio"
                  name="dayTypeChoice"
                  value="holiday"
                  checked={chosenType === 'holiday'}
                  onChange={() => setChosenType('holiday')}
                  className="text-rose-600 focus:ring-rose-500"
                />
                <span className="font-bold text-rose-700 dark:text-rose-300">Holiday [H] (Off-day / Sunday holiday)</span>
              </label>

              <label className="flex items-center space-x-2 cursor-pointer font-sans text-xs">
                <input
                  type="radio"
                  name="dayTypeChoice"
                  value="partial"
                  checked={chosenType === 'partial'}
                  onChange={() => setChosenType('partial')}
                  className="text-amber-600 focus:ring-amber-500"
                />
                <span className="font-medium text-amber-700 dark:text-amber-300">Partial Day [P] (Half-day / partial working)</span>
              </label>
            </div>
          </div>

          {/* SECTION 3: Task Eligibility Filter Rule & Policy Signed Off (FR-6.3) */}
          <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 font-sans text-xs space-y-2">
            <div className="flex items-center space-x-2 font-bold text-blue-900 dark:text-blue-200">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>FR-6.3 Display-Only & Eligibility Rule (No Capacity Math)</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Tasks tagged <strong className="text-slate-800 dark:text-slate-100">[Workday]</strong>,{' '}
              <strong className="text-slate-800 dark:text-slate-100">[Holiday]</strong>, or{' '}
              <strong className="text-slate-800 dark:text-slate-100">[Both]</strong> surface only on matching day types.
            </p>
            <p className="text-slate-500 dark:text-slate-400 text-[11px]">
              &bull; <strong>Signed-Off Policy (Section 1.2):</strong> Day types do <em>NOT</em> trigger automated capacity deductions or mathematical adjustments in monthly time budgets (Month View #2).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
