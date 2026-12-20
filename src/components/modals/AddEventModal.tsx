import React, { useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayType, EventRecurrence } from '../../types';
import { formatTime12Hour, getTodayDateStr, toTimeInputValue } from '../../utils/dateUtils';
import { X, Calendar, Repeat, RotateCcw } from 'lucide-react';

interface AddEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDate?: string;
}

export const AddEventModal: React.FC<AddEventModalProps> = ({
  isOpen,
  onClose,
  initialDate = ''
}) => {
  const { addDayEvent } = usePlanner();

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState<string>('');
  const [dayTypeLabel, setDayTypeLabel] = useState<DayType>('workday');
  const [repeat, setRepeat] = useState<EventRecurrence>('none');
  const [isShadow, setIsShadow] = useState<boolean>(false);
  const [autoPush, setAutoPush] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleClearForm = () => {
    setTitle('');
    setDate('');
    setTime('');
    setDuration('');
    setDayTypeLabel('workday');
    setRepeat('none');
    setIsShadow(false);
    setAutoPush(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    addDayEvent({
      title: title.trim(),
      date: date.trim() || initialDate || getTodayDateStr(),
      time: time.trim() || '09:00',
      duration: duration.trim() === '' ? 30 : Math.max(0, Number(duration) || 0),
      dayTypeLabel,
      repeat,
      isShadow,
      autoPush
    });

    handleClearForm();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden font-sans">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80">
          <div className="flex items-center space-x-2">
            <Calendar className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white font-mono">
              ADD DAY EVENT & APPOINTMENT
            </h2>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleClearForm}
              className="flex items-center space-x-1 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors"
              title="Clear all fields"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Event Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Design Review, Sprint Sync, or Dental Checkup"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Time
                </label>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                  {time ? formatTime12Hour(time) : 'Default 09:00'}
                </span>
              </div>
              <input
                type="time"
                value={toTimeInputValue(time)}
                onChange={e => setTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Duration (mins)
              </label>
              <input
                type="number"
                min="0"
                value={duration}
                onChange={e => setDuration(e.target.value)}
                placeholder="e.g. 0 or 30"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Day Type Label
              </label>
              <select
                value={dayTypeLabel}
                onChange={e => setDayTypeLabel(e.target.value as DayType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
              >
                <option value="workday">Workday</option>
                <option value="holiday">Holiday</option>
                <option value="partial">Partial Day</option>
              </select>
            </div>
          </div>

          {/* Repeat Recurrence Options (Daily, Weekly, Monthly, Yearly, None) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center">
              <Repeat className="w-3.5 h-3.5 mr-1 text-emerald-600 dark:text-emerald-400" />
              Repeat Recurrence
            </label>
            <select
              value={repeat}
              onChange={e => setRepeat(e.target.value as EventRecurrence)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            >
              <option value="none">None (Does not repeat)</option>
              <option value="daily">Daily (Repeats every day)</option>
              <option value="weekday">Weekday (Calendar Workdays only)</option>
              <option value="holiday">Holiday (Calendar Holidays only)</option>
              <option value="weekly">Weekly (Repeats same day every week)</option>
              <option value="monthly">Monthly (Repeats same date each month)</option>
              <option value="yearly">Yearly (Repeats annually on this date)</option>
            </select>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Recurring events automatically replicate across all past and future calendar horizons.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center space-x-2 p-2.5 rounded-lg border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/30 text-xs font-semibold text-violet-800 dark:text-violet-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isShadow}
                onChange={e => setIsShadow(e.target.checked)}
                className="rounded border-violet-300 text-violet-600 focus:ring-violet-500"
              />
              <span>Shadow Event (allows overlap)</span>
            </label>
            <label className="flex items-center space-x-2 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-semibold text-emerald-800 dark:text-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPush}
                onChange={e => setAutoPush(e.target.checked)}
                className="rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Auto Push to Active Window</span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleClearForm}
              className="flex items-center space-x-1 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow font-mono"
              >
                Save Event
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
