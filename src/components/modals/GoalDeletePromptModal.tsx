import React, { useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { Goal } from '../../types';
import { AlertTriangle, X } from 'lucide-react';

interface GoalDeletePromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  goal: Goal | null;
}

export const GoalDeletePromptModal: React.FC<GoalDeletePromptModalProps> = ({
  isOpen,
  onClose,
  goal
}) => {
  const { goals, tasks, deleteGoal } = usePlanner();
  const [action, setAction] = useState<'reassign' | 'archive'>('reassign');
  const [targetGoalId, setTargetGoalId] = useState<string>('');

  if (!isOpen || !goal) return null;

  const linkedTasks = tasks.filter(t => t.goalId === goal.id);
  const otherGoals = goals.filter(g => g.id !== goal.id);

  const handleConfirm = () => {
    deleteGoal(goal.id, action, targetGoalId || undefined);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-amber-200 dark:border-amber-900/50 w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-amber-50 dark:bg-amber-950/30">
          <div className="flex items-center space-x-2 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="w-5 h-5" />
            <h2 className="text-base font-bold">Data Integrity Protection</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs text-slate-700 dark:text-slate-300">
          <p>
            You are deleting <span className="font-bold text-slate-900 dark:text-white">"{goal.name}"</span>.
            There are currently <span className="font-bold text-blue-600">{linkedTasks.length} linked tasks</span>.
          </p>
          <div className="bg-amber-50 dark:bg-amber-950/20 p-3 rounded-lg border border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-300">
            <strong>BRD Data Integrity Policy:</strong> Deleting a Goal must prompt user to either reassign linked tasks in Task Master or archive them, preventing orphaned task records.
          </div>

          <div className="space-y-2 pt-2">
            <label className="flex items-center space-x-2 cursor-pointer font-medium">
              <input
                type="radio"
                name="deleteAction"
                checked={action === 'reassign'}
                onChange={() => setAction('reassign')}
                className="text-blue-600 focus:ring-blue-500"
              />
              <span>Reassign {linkedTasks.length} linked tasks to another Goal</span>
            </label>

            {action === 'reassign' && (
              <div className="pl-6 pt-1">
                <select
                  value={targetGoalId}
                  onChange={e => setTargetGoalId(e.target.value)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="">-- Choose Target Goal --</option>
                  {otherGoals.map(og => (
                    <option key={og.id} value={og.id}>
                      {og.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="flex items-center space-x-2 cursor-pointer font-medium pt-2">
              <input
                type="radio"
                name="deleteAction"
                checked={action === 'archive'}
                onChange={() => setAction('archive')}
                className="text-blue-600 focus:ring-blue-500"
              />
              <span>Archive all linked tasks (remove goal association)</span>
            </label>
          </div>

          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg shadow"
            >
              Confirm & Delete Goal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
