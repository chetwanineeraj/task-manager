import React, { useEffect, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayTypeFilter, Task, TaskItemType, TaskRecurrence, TaskStatus } from '../../types';
import { clampDateTimeToMinDate, extractTimePart, formatTime12Hour, fromDateTimeLocalValue, getTodayDateStr, toDateTimeLocalValue, toTimeInputValue } from '../../utils/dateUtils';
import { X, Bell, Share2, Edit3, Info, Repeat } from 'lucide-react';

interface EditTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
}

export const EditTaskModal: React.FC<EditTaskModalProps> = ({ isOpen, onClose, task }) => {
  const { goals, updateTask } = usePlanner();

  const [goalId, setGoalId] = useState<string>('');
  const [timeMinutes, setTimeMinutes] = useState<string>('');
  const [sdt, setSdt] = useState<string>('');
  const [edt, setEdt] = useState<string>('');
  const [taskQuantity, setTaskQuantity] = useState<string>('1');
  const [itemType, setItemType] = useState<TaskItemType>('regular');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [repeat, setRepeat] = useState<TaskRecurrence>('none');

  const [reminderEnabled, setReminderEnabled] = useState<boolean>(false);
  const [reminderFrequency, setReminderFrequency] = useState<'once' | 'daily' | 'weekday' | 'holiday' | 'weekly' | 'monthly' | 'yearly'>('once');
  const [reminderDate, setReminderDate] = useState<string>('');
  const [reminderTime, setReminderTime] = useState<string>('');
  const [reminderDuration, setReminderDuration] = useState<string>('');

  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [pushToCalendar, setPushToCalendar] = useState<boolean>(false);
  const [isShadow, setIsShadow] = useState<boolean>(false);
  const [autoPush, setAutoPush] = useState<boolean>(false);
  const [dayTypeTag, setDayTypeTag] = useState<DayTypeFilter>('workday');

  const todayStr = getTodayDateStr();

  useEffect(() => {
    if (task) {
      setGoalId(task.goalId || '');
      setTimeMinutes(String(task.estimatedDuration ?? 0));
      setSdt(clampDateTimeToMinDate(task.sdt, todayStr) || '');
      setEdt(clampDateTimeToMinDate(task.edt, todayStr) || '');
      setTaskQuantity(String(task.taskQuantity || 1));
      setItemType(task.itemType || 'regular');
      setStatus(task.status || 'pending');
      setRepeat(task.repeat || 'none');
      setReminderEnabled(Boolean(task.reminder?.enabled));
      setReminderFrequency(task.reminder?.frequency || 'once');
      setReminderDate(
        task.reminder?.frequency === 'once'
          ? clampDateTimeToMinDate(task.reminder?.date, todayStr) || ''
          : task.reminder?.date || ''
      );
      setReminderTime(task.reminder?.time || '');
      setReminderDuration(String(task.reminder?.durationMinutes ?? 0));
      setTitle(task.title);
      setDescription(task.description || '');
      setPushToCalendar(Boolean(task.pushToCalendar));
      setIsShadow(Boolean(task.isShadow));
      setAutoPush(Boolean(task.autoPush || task.reminder?.autoPush));
      setDayTypeTag(task.dayTypeTag || 'workday');
    }
  }, [task, todayStr]);

  if (!isOpen || !task) return null;

  const originalSdtDate = (task.sdt || '').split(' ')[0] || (task.sdt || '').split('T')[0];
  const wasScheduledInPast = Boolean(originalSdtDate && originalSdtDate < todayStr);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const parsedDuration = parseInt(timeMinutes, 10);
    const parsedQty = parseInt(taskQuantity, 10);
    const parsedRemDuration = parseInt(reminderDuration, 10);

    updateTask(task.id, {
      itemType,
      status,
      title: title.trim(),
      description: description.trim(),
      goalId: goalId || undefined,
      estimatedDuration: Number.isNaN(parsedDuration) ? 0 : Math.max(0, parsedDuration),
      sdt: sdt.trim() ? clampDateTimeToMinDate(sdt.trim(), todayStr) : undefined,
      edt: edt.trim() ? clampDateTimeToMinDate(edt.trim(), todayStr) : undefined,
      taskQuantity: Number.isNaN(parsedQty) ? 1 : Math.max(1, parsedQty),
      repeat,
      reminder: {
        enabled: reminderEnabled,
        frequency: reminderFrequency,
        date:
          reminderFrequency === 'once' && reminderDate.trim()
            ? clampDateTimeToMinDate(reminderDate.trim(), todayStr) || reminderDate.trim()
            : reminderDate.trim(),
        time: reminderTime.trim(),
        durationMinutes: Number.isNaN(parsedRemDuration) ? 0 : Math.max(0, parsedRemDuration),
        isShadow,
        isUrgent: reminderEnabled ? true : undefined,
        autoPush: reminderEnabled ? autoPush : undefined
      },
      pushToCalendar,
      isShadow,
      autoPush,
      dayTypeTag
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl my-8 overflow-hidden font-sans">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2">
            <Edit3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              EDIT TASK (TASK MASTER)
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="flex items-start space-x-2 p-3 rounded-lg bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200">
            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <span>
              Past calendar dates (before <strong>{todayStr}</strong>) remain unchanged. Edits apply to{' '}
              <strong>today ({todayStr}) and future dates only</strong>
              {wasScheduledInPast ? ` (originally scheduled on ${originalSdtDate}).` : '.'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Goal
              </label>
              <select
                value={goalId}
                onChange={e => setGoalId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">-- No Linked Goal --</option>
                {goals.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
              >
                <option value="inventory">Task Inventory</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="skipped">Skipped</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Item Type
              </label>
              <select
                value={itemType}
                onChange={e => setItemType(e.target.value as TaskItemType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
              >
                <option value="regular">Regular Task</option>
                <option value="routine">Routine Task</option>
                <option value="reminder">Standalone Reminder</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Time (minutes)
              </label>
              <input
                type="number"
                min="0"
                value={timeMinutes}
                onChange={e => setTimeMinutes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  SDT (&ge; {todayStr})
                </label>
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono font-bold">
                  {sdt ? formatTime12Hour(sdt) : 'Optional'}
                </span>
              </div>
              <input
                type="datetime-local"
                value={toDateTimeLocalValue(sdt)}
                onChange={e => setSdt(fromDateTimeLocalValue(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  EDT (&ge; {todayStr})
                </label>
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono font-bold">
                  {edt ? formatTime12Hour(edt) : 'Optional'}
                </span>
              </div>
              <input
                type="datetime-local"
                value={toDateTimeLocalValue(edt)}
                onChange={e => setEdt(fromDateTimeLocalValue(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 font-mono"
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
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
              />
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center">
                <Bell className="w-3.5 h-3.5 mr-1.5 text-blue-500" />
                Reminder
              </span>
              <div className="flex items-center space-x-6">
                <label className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="radio"
                    name="editReminderToggle"
                    checked={reminderEnabled}
                    onChange={() => {
                      setReminderEnabled(true);
                      const sdtDate = (sdt || '').trim().split(/[ T]/)[0] || '';
                      const sdtTime = extractTimePart(sdt);
                      if (!reminderDate.trim() && /^\d{4}-\d{2}-\d{2}$/.test(sdtDate)) {
                        setReminderDate(sdtDate);
                      } else if (!reminderDate.trim()) {
                        setReminderDate(todayStr);
                      }
                      if (!reminderTime.trim() && sdtTime) {
                        setReminderTime(sdtTime);
                      }
                      if ((!reminderDuration.trim() || reminderDuration === '0') && timeMinutes && timeMinutes !== '0') {
                        setReminderDuration(timeMinutes);
                      }
                    }}
                    className="mr-1.5 text-blue-600 focus:ring-blue-500"
                  />
                  Yes
                </label>
                <label className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="radio"
                    name="editReminderToggle"
                    checked={!reminderEnabled}
                    onChange={() => setReminderEnabled(false)}
                    className="mr-1.5 text-blue-600 focus:ring-blue-500"
                  />
                  No
                </label>
              </div>
            </div>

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
                    onChange={e => setReminderDate(e.target.value)}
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
                    onChange={e => setReminderTime(e.target.value)}
                    className="mt-1 w-full text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-slate-800 dark:text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={reminderDuration}
                    onChange={e => setReminderDuration(e.target.value)}
                    className="mt-1 w-full text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700/80">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center">
              <Share2 className="w-3.5 h-3.5 mr-1.5 text-blue-500" />
              Push to Calendar (2-Way Sync)
            </span>
            <div className="flex items-center space-x-4">
              <label className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="editPushCalToggle"
                  checked={pushToCalendar}
                  onChange={() => setPushToCalendar(true)}
                  className="mr-1.5 text-blue-600 focus:ring-blue-500"
                />
                Yes
              </label>
              <label className="flex items-center text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="editPushCalToggle"
                  checked={!pushToCalendar}
                  onChange={() => setPushToCalendar(false)}
                  className="mr-1.5 text-blue-600 focus:ring-blue-500"
                />
                No
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                For Day Type (Schedule Eligibility Tag)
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
                      name="editDayTypeTag"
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
                Repeat Task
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

          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-200 dark:border-slate-800">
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
              Update Task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
