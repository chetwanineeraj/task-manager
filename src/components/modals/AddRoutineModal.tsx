import React, { useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayTypeFilter } from '../../types';
import { getTodayDateStr } from '../../utils/dateUtils';
import { X, Repeat, Calendar } from 'lucide-react';

interface AddRoutineModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AddRoutineModal: React.FC<AddRoutineModalProps> = ({ isOpen, onClose }) => {
  const { goals, addRoutine } = usePlanner();

  const [name, setName] = useState('');
  const [time, setTime] = useState('07:00');
  const [frequency, setFrequency] = useState('Daily');
  const [startDate, setStartDate] = useState(() => getTodayDateStr());
  const [defaultDuration, setDefaultDuration] = useState(30);
  const [dayTypeTag, setDayTypeTag] = useState<DayTypeFilter>('both');
  const [goalId, setGoalId] = useState(goals[0]?.id || '');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const cleanStart = startDate.trim() || getTodayDateStr();
    addRoutine({
      name: name.trim(),
      frequency,
      startDate: cleanStart,
      time: time || '07:00',
      defaultDuration: Number(defaultDuration) || 0,
      dayTypeTag,
      goalId: goalId || undefined
    });

    onClose();
    setName('');
    setTime('07:00');
    setFrequency('Daily');
    setStartDate(getTodayDateStr());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2">
            <Repeat className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ADD ROUTINE (ROUTINE MASTER)
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Routine Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Morning Workout or Inbox Zero"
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
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center">
                <Calendar className="w-3.5 h-3.5 mr-1 text-purple-500" />
                Start Date (YYYY-MM-DD)
              </label>
              <input
                type="text"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                placeholder={getTodayDateStr()}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Scheduled Time (HH:mm)
              </label>
              <input
                type="text"
                value={time}
                onChange={e => setTime(e.target.value)}
                placeholder="e.g. 07:00 or 19:00"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Duration (mins)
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
                    name="routineDayType"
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
              Save Routine
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
