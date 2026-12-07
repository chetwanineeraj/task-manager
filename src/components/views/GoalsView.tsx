import React, { useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { Goal } from '../../types';
import { Target, Plus, Trash2, Edit2, ChevronDown, ChevronUp, CheckCircle2, Clock } from 'lucide-react';
import { EditGoalModal } from '../modals/EditGoalModal';

interface GoalsViewProps {
  onOpenAddGoal: () => void;
  onOpenGoalDeletePrompt: (goal: Goal) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({ onOpenAddGoal, onOpenGoalDeletePrompt }) => {
  const { goals, tasks } = usePlanner();
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);

  const formatStamp = (val?: string) => {
    if (!val) return '--';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return val;
    return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-7xl mx-auto w-full font-sans">
      {/* View Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center space-x-2">
            <Target className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Goals View (Goal Summary & Progress Rollup)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            FR-3 Specification: Heterogeneous progress measurement formulas with real-time automatic rollups
          </p>
        </div>

        <button
          onClick={onOpenAddGoal}
          className="flex items-center space-x-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>[+] Add Goal</span>
        </button>
      </div>

      {/* Main Goal Summary Table (FR-3.1 & Wireframe 3) */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 font-mono text-slate-700 dark:text-slate-200">
                <th className="py-3 px-4 font-bold w-12 text-center">#</th>
                <th className="py-3 px-4 font-bold">Goal Name</th>
                <th className="py-3 px-4 font-bold">Routine/Reg.</th>
                <th className="py-3 px-4 font-bold">Effort / % Completion</th>
                <th className="py-3 px-4 font-bold text-center">Tasks #</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
              {goals.map((goal, idx) => {
                const linkedTasks = tasks.filter(t => !t.isPastSnapshot && t.goalId === goal.id);
                const completedList = linkedTasks.filter(t => t.status === 'completed');
                const pendingList = linkedTasks.filter(
                  t => t.status === 'pending' || t.status === 'in_progress' || t.status === 'inventory'
                );
                const isExpanded = expandedGoalId === goal.id;

                return (
                  <React.Fragment key={goal.id}>
                    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    {/* Index */}
                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">
                      {idx + 1}
                    </td>

                    {/* Goal Name */}
                    <td className="py-3.5 px-4 font-sans font-bold text-slate-900 dark:text-white">
                      <div className="flex items-center space-x-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: goal.color || '#3b82f6' }}
                        />
                        <span>{goal.name}</span>
                        {goal.isShadow && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                            Shadow
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 font-normal ml-4.5 block">
                        Formula: {goal.metricType.replace('_', ' ')}
                      </span>
                    </td>

                    {/* Routine / Reg. */}
                    <td className="py-3.5 px-4 capitalize font-sans">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          goal.type === 'regular'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                            : 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                        }`}
                      >
                        {goal.type === 'regular' ? 'Regular' : 'Routine'}
                      </span>
                    </td>

                    {/* Effort / % Completion (FR-3.2 Heterogeneous Formats) */}
                    <td className="py-3.5 px-4">
                      {/* Metric Type 1: Unit/Point Ratio (Regular Goals) */}
                      {goal.metricType === 'unit_ratio' && (
                        <div>
                          <div className="flex items-center space-x-2 text-slate-800 dark:text-slate-100 font-bold">
                            <span>
                              {goal.currentUnits || 0} / {goal.targetUnits || 100} ({goal.completionPercentage}%)
                            </span>
                          </div>
                          <div className="w-48 bg-slate-100 dark:bg-slate-800 h-2 rounded-full mt-1.5 overflow-hidden border border-slate-200 dark:border-slate-700">
                            <div
                              className="bg-blue-600 h-full rounded-full transition-all duration-500"
                              style={{ width: `${Math.min(100, goal.completionPercentage)}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Metric Type 2: Dual Effort & Task Count (Routine / Hybrid Goals) */}
                      {goal.metricType === 'dual_effort_tasks' && (
                        <div>
                          <div className="flex items-center space-x-2 text-slate-800 dark:text-slate-100 font-bold">
                            <span>
                              {goal.loggedHours || 0} Hours / {goal.completedTasksCount || 0} Tasks
                            </span>
                            <span className="text-slate-400 text-[11px] font-normal">
                              ({goal.completionPercentage}%)
                            </span>
                          </div>
                          <div className="w-48 bg-slate-100 dark:bg-slate-800 h-2 rounded-full mt-1.5 overflow-hidden border border-slate-200 dark:border-slate-700">
                            <div
                              className="bg-purple-600 h-full rounded-full transition-all duration-500"
                              style={{ width: `${Math.min(100, goal.completionPercentage)}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Metric Type 3: Cadence & Percentage (Routine Goals) */}
                      {goal.metricType === 'cadence_percentage' && (
                        <div>
                          <div className="flex items-center space-x-2 text-slate-800 dark:text-slate-100 font-bold">
                            <span>
                              {goal.cadencePerWeek || 6} / week ({goal.completionPercentage}%)
                            </span>
                          </div>
                          <div className="w-48 bg-slate-100 dark:bg-slate-800 h-2 rounded-full mt-1.5 overflow-hidden border border-slate-200 dark:border-slate-700">
                            <div
                              className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                              style={{ width: `${Math.min(100, goal.completionPercentage)}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Tasks # */}
                    <td className="py-3.5 px-4 text-center font-bold text-slate-700 dark:text-slate-300">
                      <button
                        type="button"
                        onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold transition-colors"
                        title="Show completed & pending tasks with timestamps"
                      >
                        <span>{linkedTasks.length}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => setEditingGoal(goal)}
                        title="Edit Goal"
                        className="p-1.5 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded transition-colors mr-1"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onOpenGoalDeletePrompt(goal)}
                        title="Delete Goal (with Task Reassignment Guard)"
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="bg-slate-50/80 dark:bg-slate-950/60">
                      <td colSpan={6} className="px-4 py-4 font-sans">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Pending / Active Tasks */}
                          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center space-x-1.5">
                                <Clock className="w-3.5 h-3.5" />
                                <span>Pending / Active ({pendingList.length})</span>
                              </span>
                            </div>
                            {pendingList.length === 0 ? (
                              <p className="text-[11px] text-slate-400 italic">No pending tasks for this goal.</p>
                            ) : (
                              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                                {pendingList.map(t => (
                                  <div
                                    key={t.id}
                                    className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                        {t.title}
                                      </span>
                                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 shrink-0">
                                        {t.status.replace('_', ' ')}
                                      </span>
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] font-mono text-slate-500">
                                      <span>Pushed: {formatStamp(t.pushedToActiveAt)}</span>
                                      <span>Started: {formatStamp(t.startedAt)}</span>
                                      <span>Dur: {t.estimatedDuration}m</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Completed Tasks */}
                          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center space-x-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Completed ({completedList.length})</span>
                              </span>
                            </div>
                            {completedList.length === 0 ? (
                              <p className="text-[11px] text-slate-400 italic">No completed tasks recorded yet.</p>
                            ) : (
                              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                                {completedList.map(t => (
                                  <div
                                    key={t.id}
                                    className="p-2 rounded border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                        {t.title}
                                      </span>
                                      <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
                                        {t.loggedTimeMinutes || t.estimatedDuration}m
                                      </span>
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] font-mono text-slate-500">
                                      <span>Start: {formatStamp(t.startedAt || t.pushedToActiveAt)}</span>
                                      <span>Completed: {formatStamp(t.completedAt)}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer Note from Wireframe 3 */}
        <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>* Progress automatically updates when linked tasks are marked complete.</span>
          <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold font-sans">
            FR-3.3 Automatic Rollup Engine Active
          </span>
        </div>
      </div>

      {editingGoal && (
        <EditGoalModal
          isOpen={!!editingGoal}
          onClose={() => setEditingGoal(null)}
          goal={editingGoal}
        />
      )}
    </div>
  );
};
