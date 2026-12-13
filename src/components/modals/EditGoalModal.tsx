import React, { useEffect, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { Goal, GoalMetricType, GoalType } from '../../types';
import { getTodayDateStr } from '../../utils/dateUtils';
import { enumerateMonthKeys } from '../../utils/budgetUtils';
import { X, Edit3 } from 'lucide-react';

interface EditGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  goal: Goal | null;
}

export const EditGoalModal: React.FC<EditGoalModalProps> = ({ isOpen, onClose, goal }) => {
  const { updateGoal, generateInventoryTasksForGoal, tasks } = usePlanner();

  const [name, setName] = useState('');
  const [type, setType] = useState<GoalType>('regular');
  const [metricType, setMetricType] = useState<GoalMetricType>('dual_effort_tasks');
  const [targetUnits, setTargetUnits] = useState<string>('100');
  const [currentUnits, setCurrentUnits] = useState<string>('0');
  const [targetHours, setTargetHours] = useState<string>('40');
  const [loggedHours, setLoggedHours] = useState<string>('0');
  const [targetTasks, setTargetTasks] = useState<string>('20');
  const [completedTasksCount, setCompletedTasksCount] = useState<string>('0');
  const [cadencePerWeek, setCadencePerWeek] = useState<string>('6');
  const [currentWeeklyCount, setCurrentWeeklyCount] = useState<string>('0');
  const [color, setColor] = useState<string>('#3b82f6');
  const [countInventoryInBudget, setCountInventoryInBudget] = useState<boolean>(false);
  const [inventoryBudgetFromMonth, setInventoryBudgetFromMonth] = useState<string>(() => getTodayDateStr().slice(0, 7));
  const [inventoryBudgetToMonth, setInventoryBudgetToMonth] = useState<string>(() => getTodayDateStr().slice(0, 7));
  const [isShadow, setIsShadow] = useState<boolean>(false);
  const [autoPush, setAutoPush] = useState<boolean>(false);

  useEffect(() => {
    if (goal) {
      setName(goal.name);
      setType(goal.type);
      setMetricType(goal.metricType);
      setTargetUnits(String(goal.targetUnits ?? 100));
      setCurrentUnits(String(goal.currentUnits ?? 0));
      setTargetHours(String(goal.targetHours ?? 40));
      setLoggedHours(String(goal.loggedHours ?? 0));
      setTargetTasks(String(goal.targetTasks ?? 20));
      setCompletedTasksCount(String(goal.completedTasksCount ?? 0));
      setCadencePerWeek(String(goal.cadencePerWeek ?? 6));
      setCurrentWeeklyCount(String(goal.currentWeeklyCount ?? 0));
      setColor(goal.color || (goal.type === 'regular' ? '#3b82f6' : '#8b5cf6'));
      setCountInventoryInBudget(Boolean(goal.countInventoryInBudget));
      const fallbackMonth = getTodayDateStr().slice(0, 7);
      const fromM = goal.inventoryBudgetFromMonth || goal.inventoryBudgetMonth || fallbackMonth;
      const toM = goal.inventoryBudgetToMonth || goal.inventoryBudgetMonth || fromM;
      setInventoryBudgetFromMonth(fromM);
      setInventoryBudgetToMonth(toM < fromM ? fromM : toM);
      setIsShadow(Boolean(goal.isShadow));
      setAutoPush(Boolean(goal.autoPush));
    }
  }, [goal]);

  if (!isOpen || !goal) return null;

  const goalInventoryCount = tasks.filter(
    t => !t.isPastSnapshot && t.status === 'inventory' && t.goalId === goal.id && t.estimatedDuration > 0
  ).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const normalizedToMonth =
      inventoryBudgetToMonth < inventoryBudgetFromMonth
        ? inventoryBudgetFromMonth
        : inventoryBudgetToMonth;

    updateGoal(goal.id, {
      name: name.trim(),
      type,
      metricType,
      color,
      isShadow,
      autoPush,
      countInventoryInBudget,
      inventoryBudgetMonth: countInventoryInBudget ? inventoryBudgetFromMonth : undefined,
      inventoryBudgetFromMonth: countInventoryInBudget ? inventoryBudgetFromMonth : undefined,
      inventoryBudgetToMonth: countInventoryInBudget ? normalizedToMonth : undefined,
      targetUnits: metricType === 'unit_ratio' ? Number(targetUnits) || 100 : undefined,
      currentUnits: metricType === 'unit_ratio' ? Number(currentUnits) || 0 : undefined,
      targetHours: metricType === 'dual_effort_tasks' ? Number(targetHours) || 40 : undefined,
      loggedHours: metricType === 'dual_effort_tasks' ? Number(loggedHours) || 0 : undefined,
      targetTasks: metricType === 'dual_effort_tasks' ? Number(targetTasks) || 20 : undefined,
      completedTasksCount: metricType === 'dual_effort_tasks' ? Number(completedTasksCount) || 0 : undefined,
      cadencePerWeek: metricType === 'cadence_percentage' ? Number(cadencePerWeek) || 6 : undefined,
      currentWeeklyCount: metricType === 'cadence_percentage' ? Number(currentWeeklyCount) || 0 : undefined
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden font-sans">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2">
            <Edit3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              EDIT GOAL (GOAL MASTER)
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Goal Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Color
              </label>
              <input
                type="color"
                value={color}
                onChange={e => setColor(e.target.value)}
                className="w-full h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1 py-1 cursor-pointer"
              />
            </div>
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
                <option value="dual_effort_tasks">Dual Effort &amp; Tasks</option>
                <option value="unit_ratio">Unit/Point Ratio</option>
                <option value="cadence_percentage">Cadence &amp; %</option>
              </select>
            </div>
          </div>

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
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
            </div>
          )}

          {metricType === 'dual_effort_tasks' && (
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-indigo-200 dark:border-indigo-900/60">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Target Effort (Hours)
                </label>
                <input
                  type="number"
                  min="1"
                  value={targetHours}
                  onChange={e => setTargetHours(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Logged Effort (Hours)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={loggedHours}
                  onChange={e => setLoggedHours(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Target Tasks Quota
                </label>
                <input
                  type="number"
                  min="1"
                  value={targetTasks}
                  onChange={e => setTargetTasks(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Completed Tasks Count
                </label>
                <input
                  type="number"
                  min="0"
                  value={completedTasksCount}
                  onChange={e => setCompletedTasksCount(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
              {goalInventoryCount === 0 &&
                (Number(targetTasks) || 0) > (Number(completedTasksCount) || 0) &&
                (Number(targetHours) || 0) > 0 && (
                  <div className="col-span-2 mt-1 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-amber-800 dark:text-amber-200">
                      0 tasks currently in Task Inventory for this goal.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const updatedFields: Partial<Goal> = {
                          name: name.trim() || goal.name,
                          type,
                          metricType,
                          targetHours: Number(targetHours) || 1,
                          loggedHours: Number(loggedHours) || 0,
                          targetTasks: Number(targetTasks) || 1,
                          completedTasksCount: Number(completedTasksCount) || 0
                        };
                        updateGoal(goal.id, updatedFields);
                        generateInventoryTasksForGoal(goal.id, { ...goal, ...updatedFields });
                      }}
                      className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[11px]"
                    >
                      Populate Inventory Tasks
                    </button>
                  </div>
                )}
            </div>
          )}

          {metricType === 'cadence_percentage' && (
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Target Frequency (/ week)
                </label>
                <input
                  type="number"
                  min="1"
                  max="7"
                  value={cadencePerWeek}
                  onChange={e => setCadencePerWeek(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Current Weekly Count
                </label>
                <input
                  type="number"
                  min="0"
                  value={currentWeeklyCount}
                  onChange={e => setCurrentWeeklyCount(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
            </div>
          )}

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
                    goalInventoryCount > 0
                      ? (goalInventoryCount / range.length).toFixed(goalInventoryCount % range.length === 0 ? 0 : 1)
                      : null;
                  return (
                    <p className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                      Spreads {goalInventoryCount} inventory task{goalInventoryCount === 1 ? '' : 's'} evenly across{' '}
                      <strong>{range.length}</strong> month{range.length === 1 ? '' : 's'}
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
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow"
            >
              Update Goal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
