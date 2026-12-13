import React, { useEffect, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayTypeFilter, TaskItemType, TaskRecurrence } from '../../types';
import {
  extractTimePart,
  formatTime12Hour,
  fromDateTimeLocalValue,
  getTodayDateStr,
  toDateTimeLocalValue,
  toTimeInputValue
} from '../../utils/dateUtils';
import { X, Bell, Share2, Plus, RotateCcw, Repeat } from 'lucide-react';

interface AddTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAddGoal: () => void;
  initialDate?: string;
}

export const AddTaskModal: React.FC<AddTaskModalProps> = ({
  isOpen,
  onClose,
  onOpenAddGoal,
  initialDate = ''
}) => {
  const { goals, addTask } = usePlanner();

  // Load completely blank by default per user requirement
  const [goalId, setGoalId] = useState<string>('');
  const [timeMinutes, setTimeMinutes] = useState<string>('');
  const [sdt, setSdt] = useState<string>('');
  const [edt, setEdt] = useState<string>('');
  const [taskQuantity, setTaskQuantity] = useState<string>('');
  const [itemType, setItemType] = useState<TaskItemType>('regular');
  const [repeat, setRepeat] = useState<TaskRecurrence>('none');

  const [reminderEnabled, setReminderEnabled] = useState<boolean>(false);
  const [reminderFrequency, setReminderFrequency] = useState<'once' | 'daily' | 'weekday' | 'holiday' | 'weekly' | 'monthly' | 'yearly'>('once');
  const [reminderDate, setReminderDate] = useState<string>('');
  const [reminderTime, setReminderTime] = useState<string>('');
  const [reminderDuration, setReminderDuration] = useState<string>('');
  const [reminderDateDirty, setReminderDateDirty] = useState<boolean>(false);
  const [reminderTimeDirty, setReminderTimeDirty] = useState<boolean>(false);
  const [reminderDurationDirty, setReminderDurationDirty] = useState<boolean>(false);

  const extractDatePart = (val: string) => {
    const part = (val || '').trim().split(/[ T]/)[0] || '';
    return /^\d{4}-\d{2}-\d{2}$/.test(part) ? part : '';
  };

  useEffect(() => {
    if (isOpen && initialDate) {
      setSdt(prev => prev || `${initialDate} 10:00`);
      setEdt(prev => prev || `${initialDate} 11:00`);
      if (!reminderDateDirty) setReminderDate(prev => prev || initialDate);
      if (!reminderTimeDirty) setReminderTime(prev => prev || '10:00');
    }
  }, [isOpen, initialDate, reminderDateDirty, reminderTimeDirty]);

  const handleTimeMinutesChange = (val: string) => {
    setTimeMinutes(val);
    if (!reminderDurationDirty) {
      setReminderDuration(val);
    }
  };

  const handleSdtChange = (val: string) => {
    setSdt(val);
    const dPart = extractDatePart(val);
    const tPart = extractTimePart(val);
    if (!reminderDateDirty && dPart) setReminderDate(dPart);
    if (!reminderTimeDirty && tPart) setReminderTime(tPart);
  };

  const handleEnableReminder = () => {
    setReminderEnabled(true);
    const dPart = extractDatePart(sdt) || getTodayDateStr();
    const tPart = extractTimePart(sdt);
    if (!reminderDateDirty && !reminderDate) setReminderDate(dPart);
    if (!reminderTimeDirty && !reminderTime && tPart) setReminderTime(tPart);
    if (!reminderDurationDirty && !reminderDuration && timeMinutes) setReminderDuration(timeMinutes);
  };

  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  
  // Push to Calendar (FR-2 #7: Enables two-way synchronization)
  const [pushToCalendar, setPushToCalendar] = useState<boolean>(false);
  const [isShadow, setIsShadow] = useState<boolean>(false);
  const [autoPush, setAutoPush] = useState<boolean>(false);
  const [saveToInventory, setSaveToInventory] = useState<boolean>(false);

  // For Day Type (FR-2 #8: Workday, Holiday, Both)
  const [dayTypeTag, setDayTypeTag] = useState<DayTypeFilter>('workday');

  if (!isOpen) return null;

  // Clear form helper to reset all prefilled data
  const handleClearForm = () => {
    setGoalId('');
    setTimeMinutes('');
    setSdt('');
    setEdt('');
    setTaskQuantity('');
    setItemType('regular');
    setRepeat('none');
    setReminderEnabled(false);
    setReminderFrequency('once');
    setReminderDate('');
    setReminderTime('');
    setReminderDuration('');
    setReminderDateDirty(false);
    setReminderTimeDirty(false);
    setReminderDurationDirty(false);
    setTitle('');
    setDescription('');
    setPushToCalendar(false);
    setIsShadow(false);
    setAutoPush(false);
    setSaveToInventory(false);
    setDayTypeTag('workday');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    addTask({
      itemType,
      title: title.trim(),
      description: description.trim(),
      goalId: goalId || undefined,
      estimatedDuration: Number(timeMinutes) || 0,
      sdt: sdt.trim() ? sdt.trim() : undefined,
      edt: edt.trim() ? edt.trim() : undefined,
      taskQuantity: Number(taskQuantity) || 1,
      repeat,
      reminder: {
        enabled: reminderEnabled,
        frequency: reminderFrequency,
        date: reminderDate.trim(),
        time: reminderTime.trim(),
        durationMinutes: Number(reminderDuration) || 0,
        isShadow,
        isUrgent: reminderEnabled ? true : undefined,
        autoPush: reminderEnabled ? autoPush : undefined
      },
      pushToCalendar,
      isShadow,
      autoPush,
      dayTypeTag,
      status: saveToInventory ? 'inventory' : 'pending'
    });

    handleClearForm();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl my-8 overflow-hidden font-sans">
        {/* Wireframe Header: +-- ADD NEW TASK [ Clear ] [ X ] --+ */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2">
            <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/50 px-2 py-0.5 rounded">
              FR-2
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ADD NEW TASK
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
              <span>Clear Form</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* 1. Goal Dropdown + Inline [+ Add Goal] */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              1. Goal
            </label>
            <div className="flex items-center space-x-2">
              <select
                value={goalId}
                onChange={e => setGoalId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">-- No Linked Goal --</option>
                {goals.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.type})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onOpenAddGoal}
                className="flex items-center space-x-1 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Goal</span>
              </button>
            </div>
          </div>

          {/* 2. Time (minutes) *(Set 0 for no end-of-day rollover)* */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                2. Time (minutes)
              </label>
              <span className="text-xs font-mono text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                *(Set 0 for no end-of-day rollover)*
              </span>
            </div>
            <input
              type="number"
              min="0"
              value={timeMinutes}
              onChange={e => handleTimeMinutesChange(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              placeholder="e.g. 45 (leave blank or 0 for no rollover)"
            />
          </div>

          {/* 3. Schedule: SDT / EDT / No. of Tasks (Optional Dates) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  SDT (Start Date & Time)
                </label>
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono font-bold">
                  {sdt ? formatTime12Hour(sdt) : 'Optional'}
                </span>
              </div>
              <input
                type="datetime-local"
                value={toDateTimeLocalValue(sdt)}
                onChange={e => handleSdtChange(fromDateTimeLocalValue(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  EDT (End Date & Time)
                </label>
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono font-bold">
                  {edt ? formatTime12Hour(edt) : 'Optional'}
                </span>
              </div>
              <input
                type="datetime-local"
                value={toDateTimeLocalValue(edt)}
                onChange={e => setEdt(fromDateTimeLocalValue(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                No. of Tasks
              </label>
              <input
                type="number"
                min="1"
                value={taskQuantity}
                onChange={e => setTaskQuantity(e.target.value)}
                placeholder="1"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* 4. Reminder Binary Toggle: Yes / No *(Reminders never roll over)* */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center">
                <Bell className="w-3.5 h-3.5 mr-1.5 text-rose-500" />
                4. Reminder
                <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  Urgent
                </span>
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                *(Reminders never roll over)*
              </span>
            </div>
            <div className="flex items-center space-x-6 mt-2">
              <label className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="reminderToggle"
                  checked={reminderEnabled}
                  onChange={handleEnableReminder}
                  className="mr-1.5 text-blue-600 focus:ring-blue-500"
                />
                Yes
              </label>
              <label className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="reminderToggle"
                  checked={!reminderEnabled}
                  onChange={() => setReminderEnabled(false)}
                  className="mr-1.5 text-blue-600 focus:ring-blue-500"
                />
                No
              </label>
            </div>

            {/* Dynamic expanded sub-panel when Yes: Frequency, Date, Time, Duration */}
            {reminderEnabled && (
              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Frequency
                  </label>
                  <select
                    value={reminderFrequency}
                    onChange={e => setReminderFrequency(e.target.value as any)}
                    className="mt-1 w-full text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-slate-800 dark:text-slate-200"
                  >
                    <option value="once">Once</option>
                    <option value="daily">Daily</option>
                    <option value="weekday">Weekday (Workdays)</option>
                    <option value="holiday">Holiday (Holidays)</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Date
                  </label>
                  <input
                    type="date"
                    value={reminderDate}
                    onChange={e => {
                      setReminderDateDirty(true);
                      setReminderDate(e.target.value);
                    }}
                    className="mt-1 w-full text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-slate-800 dark:text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Time
                  </label>
                  <input
                    type="time"
                    value={toTimeInputValue(reminderTime)}
                    onChange={e => {
                      setReminderTimeDirty(true);
                      setReminderTime(e.target.value);
                    }}
                    className="mt-1 w-full text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-slate-800 dark:text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    value={reminderDuration}
                    onChange={e => {
                      setReminderDurationDirty(true);
                      setReminderDuration(e.target.value);
                    }}
                    className="mt-1 w-full text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-slate-800 dark:text-slate-200"
                    placeholder="e.g. 15"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 5. Title (Required) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              5. Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              placeholder="e.g. Implement user authentication or review sprint report"
            />
          </div>

          {/* 6. Description (Multi-line) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              6. Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              placeholder="Provide actionable context or sub-task notes..."
            />
          </div>

          {/* 7. Push to Calendar: Yes / No *(Enables 2-Way Google Cal Sync)* */}
          <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700/80">
            <div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center">
                <Share2 className="w-3.5 h-3.5 mr-1.5 text-blue-500" />
                7. Push to Calendar
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                *(Enables 2-Way Google Calendar Synchronization)*
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <label className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="pushCalToggle"
                  checked={pushToCalendar}
                  onChange={() => setPushToCalendar(true)}
                  className="mr-1.5 text-blue-600 focus:ring-blue-500"
                />
                Yes
              </label>
              <label className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="pushCalToggle"
                  checked={!pushToCalendar}
                  onChange={() => setPushToCalendar(false)}
                  className="mr-1.5 text-blue-600 focus:ring-blue-500"
                />
                No
              </label>
            </div>
          </div>

          {/* 8. For Day Type : Workday / Holiday / Both */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                8. For Day Type (Schedule Eligibility Tag)
              </label>
              <div className="flex items-center space-x-2">
                {(['workday', 'holiday', 'both'] as DayTypeFilter[]).map(type => (
                  <label
                    key={type}
                    className={`flex items-center px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-all ${
                      dayTypeTag === type
                        ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950/40 dark:border-blue-700 dark:text-blue-300'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="dayTypeTag"
                      value={type}
                      checked={dayTypeTag === type}
                      onChange={() => setDayTypeTag(type)}
                      className="mr-1.5 text-blue-600 focus:ring-blue-500"
                    />
                    {type === 'workday' && 'Workday'}
                    {type === 'holiday' && 'Holiday'}
                    {type === 'both' && 'Both'}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center">
                <Repeat className="w-3.5 h-3.5 mr-1 text-blue-500" />
                9. Repeat Task
              </label>
              <select
                value={repeat}
                onChange={e => setRepeat(e.target.value as TaskRecurrence)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="none">None (One-time task)</option>
                <option value="daily">Daily (Repeats every day)</option>
                <option value="weekday">Weekday (Calendar Workdays only)</option>
                <option value="holiday">Holiday (Calendar Holidays only)</option>
                <option value="weekly">Weekly (Repeats weekly)</option>
                <option value="monthly">Monthly (Repeats monthly)</option>
                <option value="yearly">Yearly (Repeats yearly)</option>
              </select>
            </div>
          </div>

          {/* Shadow Task & Auto Push Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center space-x-2 p-2.5 rounded-lg border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/30 text-xs font-semibold text-violet-800 dark:text-violet-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isShadow}
                onChange={e => setIsShadow(e.target.checked)}
                className="rounded border-violet-300 text-violet-600 focus:ring-violet-500"
              />
              <span>Shadow Task / Reminder (allows overlap)</span>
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

          <label className="flex items-center space-x-2 p-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs font-semibold text-indigo-800 dark:text-indigo-200 cursor-pointer">
            <input
              type="checkbox"
              checked={saveToInventory}
              onChange={e => setSaveToInventory(e.target.checked)}
              className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Save to Task Inventory (unscheduled backlog instead of active Queue)</span>
          </label>

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleClearForm}
              className="flex items-center space-x-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset / Clear All</span>
            </button>
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow transition-colors"
              >
                Save Task
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
