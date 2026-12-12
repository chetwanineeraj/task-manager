import React, { useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { GoalMetricType, GoalType } from '../../types';
import { getTodayDateStr, splitEffortIntoTaskDurations } from '../../utils/dateUtils';
import { enumerateMonthKeys, formatMinutesDuration } from '../../utils/budgetUtils';
import { X, Target, RotateCcw, Info } from 'lucide-react';

interface AddGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AddGoalModal: React.FC<AddGoalModalProps> = ({ isOpen, onClose }) => {
  const { addGoal } = usePlanner();

  const [name, setName] = useState('');
  const [type, setType] = useState<GoalType>('regular');
  const [metricType, setMetricType] = useState<GoalMetricType>('dual_effort_tasks');
  const [targetUnits, setTargetUnits] = useState<string>('100');
  const [currentUnits, setCurrentUnits] = useState<string>('0');
  const [targetHours, setTargetHours] = useState<string>('40');
  const [loggedHours, setLoggedHours] = useState<string>('0');
  const [targetTasks, setTargetTasks] = useState<string>('20');
  const [cadencePerWeek, setCadencePerWeek] = useState<string>('6');
  const [countInventoryInBudget, setCountInventoryInBudget] = useState<boolean>(false);
  const [inventoryBudgetFromMonth, setInventoryBudgetFromMonth] = useState<string>(() => getTodayDateStr().slice(0, 7));
  const [inventoryBudgetToMonth, setInventoryBudgetToMonth] = useState<string>(() => getTodayDateStr().slice(0, 7));
  const [isShadow, setIsShadow] = useState<boolean>(false);
  const [autoPush, setAutoPush] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleClearForm = () => {
    setName('');
    setType('regular');
    setMetricType('dual_effort_tasks');
    setTargetUnits('');
    setCurrentUnits('');
    setTargetHours('');
    setLoggedHours('');
    setTargetTasks('');
    setCadencePerWeek('');
    setCountInventoryInBudget(false);
    const curMonth = getTodayDateStr().slice(0, 7);
    setInventoryBudgetFromMonth(curMonth);
    setInventoryBudgetToMonth(curMonth);
    setIsShadow(false);
    setAutoPush(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const normalizedToMonth =
      inventoryBudgetToMonth < inventoryBudgetFromMonth
        ? inventoryBudgetFromMonth
        : inventoryBudgetToMonth;

    addGoal({
      name: name.trim(),
      type,
      metricType,
      targetUnits: metricType === 'unit_ratio' ? (Number(targetUnits) || 100) : undefined,
      currentUnits: metricType === 'unit_ratio' ? (Number(currentUnits) || 0) : undefined,
      targetHours: metricType === 'dual_effort_tasks' ? (Number(targetHours) || 40) : undefined,
      loggedHours: metricType === 'dual_effort_tasks' ? (Number(loggedHours) || 0) : undefined,
      targetTasks: metricType === 'dual_effort_tasks' ? (Number(targetTasks) || 20) : undefined,
      cadencePerWeek: metricType === 'cadence_percentage' ? (Number(cadencePerWeek) || 6) : undefined,
      currentWeeklyCount: 0,
      completedTasksCount: 0,
      color: type === 'regular' ? '#3b82f6' : '#8b5cf6',
      isShadow,
      autoPush,
      countInventoryInBudget,
      inventoryBudgetMonth: countInventoryInBudget ? inventoryBudgetFromMonth : undefined,
      inventoryBudgetFromMonth: countInventoryInBudget ? inventoryBudgetFromMonth : undefined,
      inventoryBudgetToMonth: countInventoryInBudget ? normalizedToMonth : undefined
    });

    handleClearForm();
    onClose();
  };

  const parsedTargetHours = Number(targetHours) || 0;
  const parsedTargetTasks = Number(targetTasks) || 0;
  const splitPreview =
    metricType === 'dual_effort_tasks' && parsedTargetHours > 0 && parsedTargetTasks > 0
      ? splitEffortIntoTaskDurations(parsedTargetHours, parsedTargetTasks)
      : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2">
            <Target className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              CREATE GOAL (GOAL MASTER)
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
              Goal Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. ABC — Backend Architecture or Fitness Marathon"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Classification (Type)
              </label>
              <select
                value={type}
                onChange={e => setType(e.target.value as GoalType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
              >
                <option value="regular">Regular Goal</option>
                <option value="routine">Routine Goal</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Progress Metric Formula
              </label>
              <select
                value={metricType}
                onChange={e => setMetricType(e.target.value as GoalMetricType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
              >
                <option value="dual_effort_tasks">Dual Effort & Tasks (Hours + Task Count)</option>
                <option value="unit_ratio">Unit/Point Ratio (e.g. 56/100 Points)</option>
                <option value="cadence_percentage">Cadence & % (e.g. 6 times/week)</option>
              </select>
            </div>
          </div>

          {/* Metric-specific inputs */}
          {metricType === 'unit_ratio' && (
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Target Units / Points
                </label>
                <input
                  type="number"
                  min="1"
                  value={targetUnits}
                  onChange={e => setTargetUnits(e.target.value)}
                  placeholder="100"
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Current Units Logged
                </label>
                <input
                  type="number"
                  min="0"
                  value={currentUnits}
                  onChange={e => setCurrentUnits(e.target.value)}
                  placeholder="0"
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
            </div>
          )}

          {metricType === 'dual_effort_tasks' && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-indigo-200 dark:border-indigo-900/60 space-y-2.5">
              <div className="flex items-start space-x-2">
                <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 flex-shrink-0" />
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-tight">
                  <strong className="text-indigo-600 dark:text-indigo-400">Dual Effort Formula:</strong> Goal progress is calculated as a 50/50 blend:{' '}
                  <em>(Logged Hours / Target Hours × 50%) + (Completed Tasks / Target Tasks × 50%)</em>.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Target Effort (Hours)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={targetHours}
                    onChange={e => setTargetHours(e.target.value)}
                    placeholder="e.g. 40"
                    className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                  />
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">Accounts for 50% of progress</span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Target Tasks Quota (No. of Tasks)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={targetTasks}
                    onChange={e => setTargetTasks(e.target.value)}
                    placeholder="e.g. 20"
                    className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium text-indigo-700 dark:text-indigo-300"
                  />
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">Accounts for 50% of progress</span>
                </div>
              </div>

              {splitPreview.length > 0 && (
                <div className="p-2 rounded bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-[11px] font-mono text-indigo-800 dark:text-indigo-200">
                  Auto-adds <strong>{splitPreview.length}</strong> tasks &times;{' '}
                  <strong>
                    {splitPreview[0] === splitPreview[splitPreview.length - 1]
                      ? formatMinutesDuration(splitPreview[0])
                      : `${formatMinutesDuration(splitPreview[splitPreview.length - 1])}–${formatMinutesDuration(splitPreview[0])}`}
                  </strong>{' '}
                  each ({parsedTargetHours}h total) to <strong>Task Inventory</strong> (hidden from Calendar until pushed to Queue).
                </div>
              )}
            </div>
          )}

          {metricType === 'cadence_percentage' && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Target Frequency (Cadence per week)
              </label>
              <input
                type="number"
                min="1"
                max="7"
                value={cadencePerWeek}
                onChange={e => setCadencePerWeek(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                placeholder="6"
              />
            </div>
          )}

          {/* Budget Counting Option for Task Inventory */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
            <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={countInventoryInBudget}
                onChange={e => setCountInventoryInBudget(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Count unscheduled Task Inventory in Monthly Budget</span>
            </label>
            {countInventoryInBudget && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      From Month:
                    </label>
                    <input
                      type="month"
                      value={inventoryBudgetFromMonth}
                      onChange={e => {
                        const val = e.target.value;
                        setInventoryBudgetFromMonth(val);
                        if (val && inventoryBudgetToMonth < val) {
                          setInventoryBudgetToMonth(val);
                        }
                      }}
                      className="w-full px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      To Month:
                    </label>
                    <input
                      type="month"
                      min={inventoryBudgetFromMonth}
                      value={inventoryBudgetToMonth}
                      onChange={e => {
                        const val = e.target.value;
                        setInventoryBudgetToMonth(
                          val && val < inventoryBudgetFromMonth ? inventoryBudgetFromMonth : val
                        );
                      }}
                      className="w-full px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    />
                  </div>
                </div>
                {(() => {
                  const range = enumerateMonthKeys(inventoryBudgetFromMonth, inventoryBudgetToMonth);
                  if (range.length === 0) return null;
                  const perMonth =
                    parsedTargetTasks > 0
                      ? (parsedTargetTasks / range.length).toFixed(parsedTargetTasks % range.length === 0 ? 0 : 1)
                      : null;
                  return (
                    <p className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                      Spreads inventory evenly across <strong>{range.length}</strong> month
                      {range.length === 1 ? '' : 's'}
                      {perMonth ? ` (~${perMonth} tasks/month)` : ''}.
                    </p>
                  );
                })()}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center space-x-2 p-2.5 rounded-lg border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/30 text-xs font-semibold text-violet-800 dark:text-violet-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isShadow}
                onChange={e => setIsShadow(e.target.checked)}
                className="rounded border-violet-300 text-violet-600 focus:ring-violet-500"
              />
              <span>Shadow Goal</span>
            </label>
            <label className="flex items-center space-x-2 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-semibold text-emerald-800 dark:text-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPush}
                onChange={e => setAutoPush(e.target.checked)}
                className="rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Auto Push Tasks to Active Window</span>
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
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow"
              >
                Save Goal
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
