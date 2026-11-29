import React, { useState, useEffect } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayTypeFilter, Routine } from '../../types';
import { clampDateTimeToMinDate, formatTime12Hour, getTodayDateStr } from '../../utils/dateUtils';
import { X, Edit3, Info, Calendar } from 'lucide-react';

interface EditRoutineModalProps {
  isOpen: boolean;
  onClose: () => void;
  routine: Routine | null;
}

export const EditRoutineModal: React.FC<EditRoutineModalProps> = ({ isOpen, onClose, routine }) => {
  const { goals, updateRoutine } = usePlanner();

  const [name, setName] = useState('');
  const [time, setTime] = useState('07:00');
  const [frequency, setFrequency] = useState('Daily');
  const [startDate, setStartDate] = useState(() => getTodayDateStr());
  const [defaultDuration, setDefaultDuration] = useState(30);
  const [dayTypeTag, setDayTypeTag] = useState<DayTypeFilter>('both');
  const [goalId, setGoalId] = useState('');

  const todayStr = getTodayDateStr();

  useEffect(() => {
    if (routine) {
      setName(routine.name);
      setTime(routine.time || '07:00');
      setFrequency(routine.frequency || 'Daily');
      setStartDate(
        clampDateTimeToMinDate(routine.startDate || routine.effectiveFrom, todayStr) || todayStr
      );
      setDefaultDuration(routine.defaultDuration);
      setDayTypeTag(routine.dayTypeTag);
      setGoalId(routine.goalId || '');
    }
  }, [routine, todayStr]);

  if (!isOpen || !routine) return null;

  const standardFrequencies = ['Daily', 'Weekly', 'Monthly', 'Yearly'];
  const hasCustomLegacyFreq = frequency && !standardFrequencies.some(f => f.toLowerCase() === frequency.toLowerCase());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const cleanStart = clampDateTimeToMinDate(startDate.trim(), todayStr) || todayStr;
    updateRoutine(routine.id, {
      name: name.trim(),
      time: time || '07:00',
      frequency,
      startDate: cleanStart,
      defaultDuration: Number(defaultDuration) || 0,
      dayTypeTag,
      goalId: goalId || undefined
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden font-sans">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2">
            <Edit3 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              EDIT ROUTINE
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-purple-50/80 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 text-[11px] text-purple-900 dark:text-purple-200">
            <Info className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
            <span>
              Past calendar dates (before <strong>{getTodayDateStr()}</strong>) remain unchanged. Edits apply from today onward.
            </span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Routine Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-purple-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Frequency
              </label>
              <select
                value={frequency}
                onChange={e => setFrequency(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-purple-500 focus:outline-none"
              >
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
                <option value="Yearly">Yearly</option>
                {hasCustomLegacyFreq && <option value={frequency}>{frequency}</option>}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center">
                <Calendar className="w-3.5 h-3.5 mr-1 text-purple-500" />
                Start Date (&ge; {todayStr})
              </label>
              <input
                type="text"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                placeholder={todayStr}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Scheduled Time
                </label>
                <span className="text-[10px] font-mono text-purple-600 dark:text-purple-400 font-bold">
                  {formatTime12Hour(time)}
                </span>
              </div>
              <input
                type="text"
                value={time}
                onChange={e => setTime(e.target.value)}
                placeholder="07:00 or 7:00 AM"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Duration (m)
              </label>
              <input
                type="number"
                min="0"
                value={defaultDuration}
                onChange={e => setDefaultDuration(parseInt(e.target.value) || 0)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Linked Goal
            </label>
            <select
              value={goalId}
              onChange={e => setGoalId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
            >
              <option value="">-- No Linked Goal --</option>
              {goals.map(g => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Day-Type Tag
            </label>
            <div className="flex items-center space-x-3">
              {(['workday', 'holiday', 'both'] as DayTypeFilter[]).map(type => (
                <label key={type} className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="radio"
                    name="editRoutineDayType"
                    value={type}
                    checked={dayTypeTag === type}
                    onChange={() => setDayTypeTag(type)}
                    className="mr-1 text-purple-600 focus:ring-purple-500"
                  />
                  {type === 'workday' && 'Workday'}
                  {type === 'holiday' && 'Holiday'}
                  {type === 'both' && 'Both'}
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg shadow"
            >
              Update Routine
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
