import React, { useEffect, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { DayEvent, Goal, Routine, Task } from '../../types';
import { Database, Search, Plus, Trash2, Edit2, X, CheckSquare, Target, Repeat, Calendar } from 'lucide-react';
import { EditTaskModal } from './EditTaskModal';
import { EditGoalModal } from './EditGoalModal';
import { EditRoutineModal } from './EditRoutineModal';
import { EditEventModal } from './EditEventModal';

export type MasterRepoTab = 'tasks' | 'goals' | 'routines' | 'events';

interface MasterRepositoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: MasterRepoTab;
  onOpenAddTask: () => void;
  onOpenAddGoal: () => void;
  onOpenAddRoutine: () => void;
  onOpenAddEvent: () => void;
  onOpenGoalDeletePrompt: (goal: Goal) => void;
}

export const MasterRepositoriesModal: React.FC<MasterRepositoriesModalProps> = ({
  isOpen,
  onClose,
  defaultTab = 'tasks',
  onOpenAddTask,
  onOpenAddGoal,
  onOpenAddRoutine,
  onOpenAddEvent,
  onOpenGoalDeletePrompt
}) => {
  const { tasks, goals, routines, dayEvents, deleteTask, deleteTasks, deleteRoutine, deleteDayEvent } = usePlanner();
  const [activeMasterTab, setActiveMasterTab] = useState<MasterRepoTab>(defaultTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [taskGoalFilter, setTaskGoalFilter] = useState<string>('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>('all');
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [editingEvent, setEditingEvent] = useState<DayEvent | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveMasterTab(defaultTab);
      setSelectedTaskIds([]);
    }
  }, [isOpen, defaultTab]);

  if (!isOpen) return null;

  const liveTasks = tasks.filter(t => !t.isPastSnapshot);
  const liveRoutines = routines.filter(r => !r.isPastSnapshot);
  const liveEvents = dayEvents.filter(e => !e.isPastSnapshot);

  const q = searchQuery.toLowerCase();

  const filteredTasks = liveTasks.filter(t => {
    const matchesSearch =
      t.title.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (taskGoalFilter === '__general__' && t.goalId) return false;
    if (taskGoalFilter !== 'all' && taskGoalFilter !== '__general__' && t.goalId !== taskGoalFilter) {
      return false;
    }
    if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) return false;
    return true;
  });

  const allVisibleSelected =
    filteredTasks.length > 0 && filteredTasks.every(t => selectedTaskIds.includes(t.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredTasks.map(t => t.id));
      setSelectedTaskIds(prev => prev.filter(id => !visibleSet.has(id)));
    } else {
      setSelectedTaskIds(prev => Array.from(new Set([...prev, ...filteredTasks.map(t => t.id)])));
    }
  };

  const toggleSelectTask = (id: string) => {
    setSelectedTaskIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleDeleteSelected = () => {
    if (selectedTaskIds.length === 0) return;
    if (window.confirm(`Delete ${selectedTaskIds.length} selected task(s)?`)) {
      deleteTasks(selectedTaskIds);
      setSelectedTaskIds([]);
    }
  };

  const handleDeleteFilteredGroup = () => {
    if (filteredTasks.length === 0) return;
    if (window.confirm(`Delete all ${filteredTasks.length} currently filtered task(s)?`)) {
      deleteTasks(filteredTasks.map(t => t.id));
      setSelectedTaskIds([]);
    }
  };

  const filteredGoals = goals.filter(g =>
    g.name.toLowerCase().includes(q)
  );

  const filteredRoutines = liveRoutines.filter(r =>
    r.name.toLowerCase().includes(q)
  );

  const filteredEvents = liveEvents.filter(evt =>
    evt.title.toLowerCase().includes(q) ||
    evt.date.toLowerCase().includes(q) ||
    (evt.repeat || 'none').toLowerCase().includes(q)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-5xl my-6 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2">
            <Database className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Master Repositories & Databases
              </h2>
              <p className="text-xs text-slate-500">
                Core Master Entities (BRD Section 2): Task Master, Goal Master, Routine Master &amp; Event Master
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs & Search Bar */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveMasterTab('tasks')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeMasterTab === 'tasks'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-400 dark:border-blue-800'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Task Master ({liveTasks.length})</span>
            </button>
            <button
              onClick={() => setActiveMasterTab('goals')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeMasterTab === 'goals'
                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-400 dark:border-indigo-800'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Goal Master ({goals.length})</span>
            </button>
            <button
              onClick={() => setActiveMasterTab('routines')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeMasterTab === 'routines'
                  ? 'bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/50 dark:text-purple-400 dark:border-purple-800'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Routine Master ({liveRoutines.length})</span>
            </button>
            <button
              onClick={() => setActiveMasterTab('events')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeMasterTab === 'events'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Event Master ({liveEvents.length})</span>
            </button>
          </div>

          <div className="flex items-center space-x-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search repository..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 w-48 sm:w-64"
              />
            </div>

            {activeMasterTab === 'tasks' && (
              <button
                onClick={onOpenAddTask}
                className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Task</span>
              </button>
            )}
            {activeMasterTab === 'goals' && (
              <button
                onClick={onOpenAddGoal}
                className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Goal</span>
              </button>
            )}
            {activeMasterTab === 'routines' && (
              <button
                onClick={onOpenAddRoutine}
                className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-purple-600 text-white rounded-lg hover:bg-purple-700 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Routine</span>
              </button>
            )}
            {activeMasterTab === 'events' && (
              <button
                onClick={onOpenAddEvent}
                className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Event</span>
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-auto p-6">
          {/* TASK MASTER TABLE */}
          {activeMasterTab === 'tasks' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={taskGoalFilter}
                    onChange={e => setTaskGoalFilter(e.target.value)}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <option value="all">All Goals</option>
                    <option value="__general__">General / No Goal</option>
                    {goals.map(g => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={taskStatusFilter}
                    onChange={e => setTaskStatusFilter(e.target.value)}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <option value="all">All Statuses</option>
                    <option value="inventory">Inventory</option>
                    <option value="pending">Pending (Queue)</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="skipped">Skipped</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  {selectedTaskIds.length > 0 && (
                    <button
                      onClick={handleDeleteSelected}
                      className="flex items-center space-x-1 px-2.5 py-1 rounded font-semibold bg-rose-600 hover:bg-rose-700 text-white"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Selected ({selectedTaskIds.length})</span>
                    </button>
                  )}
                  {(taskGoalFilter !== 'all' || taskStatusFilter !== 'all' || searchQuery.trim()) &&
                    filteredTasks.length > 1 && (
                      <button
                        onClick={handleDeleteFilteredGroup}
                        className="flex items-center space-x-1 px-2.5 py-1 rounded font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Group ({filteredTasks.length})</span>
                      </button>
                    )}
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2.5 w-8">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          aria-label="Select all filtered tasks"
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </th>
                      <th className="p-2.5">Task ID</th>
                      <th className="p-2.5">Title & Item Type</th>
                      <th className="p-2.5">Linked Goal</th>
                      <th className="p-2.5">Duration</th>
                      <th className="p-2.5">SDT / EDT</th>
                      <th className="p-2.5">Day-Type Tag</th>
                      <th className="p-2.5">2-Way Sync</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                    {filteredTasks.map(t => {
                      const goal = goals.find(g => g.id === t.goalId);
                      const isChecked = selectedTaskIds.includes(t.id);
                      return (
                        <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-2.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectTask(t.id)}
                              aria-label={`Select ${t.title}`}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                          </td>
                          <td className="p-2.5 text-slate-500">{t.id}</td>
                        <td className="p-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">
                          {t.title}
                          <span className="block font-mono text-[10px] text-slate-500 uppercase">
                            {t.itemType} {t.reminder?.enabled && '• ⏰ Reminder'}
                          </span>
                        </td>
                        <td className="p-2.5 font-sans text-slate-700 dark:text-slate-300">
                          {goal ? (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                              {goal.name}
                            </span>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="p-2.5">{t.estimatedDuration}m</td>
                        <td className="p-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <div>S: {t.sdt || '--'}</div>
                          <div>E: {t.edt || '--'}</div>
                        </td>
                        <td className="p-2.5 capitalize">{t.dayTypeTag}</td>
                        <td className="p-2.5">
                          {t.pushToCalendar ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">⇄ Sync ON</span>
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded font-sans text-[11px] font-semibold ${
                              t.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : t.status === 'in_progress'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : t.status === 'inventory'
                                ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="p-2.5 text-right font-sans">
                          <button
                            onClick={() => setEditingTask(t)}
                            className="p-1 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded mr-1"
                            title="Edit Task"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteTask(t.id)}
                            className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                            title="Delete Task"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* GOAL MASTER TABLE */}
          {activeMasterTab === 'goals' && (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Goal ID</th>
                    <th className="p-2.5">Goal Name</th>
                    <th className="p-2.5">Classification</th>
                    <th className="p-2.5">Formula & Metric</th>
                    <th className="p-2.5">Effort / Progress</th>
                    <th className="p-2.5">Tasks #</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                  {filteredGoals.map((g, idx) => {
                    const linkedTasksCount = liveTasks.filter(t => t.goalId === g.id).length;
                    return (
                      <tr key={g.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-2.5">{idx + 1}</td>
                        <td className="p-2.5 text-slate-500">{g.id}</td>
                        <td className="p-2.5 font-sans font-semibold text-slate-900 dark:text-white">
                          {g.name}
                        </td>
                        <td className="p-2.5 capitalize">{g.type}</td>
                        <td className="p-2.5 font-sans text-slate-600 dark:text-slate-400">
                          {g.metricType === 'unit_ratio' && 'Unit/Point Ratio'}
                          {g.metricType === 'dual_effort_tasks' && 'Dual Effort & Tasks'}
                          {g.metricType === 'cadence_percentage' && 'Cadence & %'}
                        </td>
                        <td className="p-2.5 font-sans">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {g.metricType === 'unit_ratio' && `${g.currentUnits || 0} / ${g.targetUnits || 100} (${g.completionPercentage}%)`}
                            {g.metricType === 'dual_effort_tasks' && `${g.loggedHours || 0} Hours / ${g.completedTasksCount || 0} Tasks`}
                            {g.metricType === 'cadence_percentage' && `${g.cadencePerWeek || 6} / week (${g.completionPercentage}%)`}
                          </div>
                          <div className="w-24 bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full mt-1 overflow-hidden">
                            <div
                              className="bg-indigo-600 h-full rounded-full"
                              style={{ width: `${g.completionPercentage}%` }}
                            />
                          </div>
                        </td>
                        <td className="p-2.5 font-sans">{linkedTasksCount}</td>
                        <td className="p-2.5 text-right font-sans">
                          <button
                            onClick={() => setEditingGoal(g)}
                            className="p-1 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded mr-1"
                            title="Edit Goal"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onOpenGoalDeletePrompt(g)}
                            className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                            title="Delete Goal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>
          )}

          {/* ROUTINE MASTER TABLE */}
          {activeMasterTab === 'routines' && (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-2.5">Routine ID</th>
                    <th className="p-2.5">Name</th>
                    <th className="p-2.5">Scheduled Time</th>
                    <th className="p-2.5">Frequency / Cadence</th>
                    <th className="p-2.5">Default Duration</th>
                    <th className="p-2.5">Day-Type Tag</th>
                    <th className="p-2.5">Daily Count Tracking</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                  {filteredRoutines.map(r => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-2.5 text-slate-500">{r.id}</td>
                      <td className="p-2.5 font-sans font-semibold text-slate-900 dark:text-white">
                        {r.name}
                      </td>
                      <td className="p-2.5 font-bold text-purple-600 dark:text-purple-400">
                        {r.time || '07:00'}
                      </td>
                      <td className="p-2.5">{r.frequency}</td>
                      <td className="p-2.5">{r.defaultDuration} mins</td>
                      <td className="p-2.5 capitalize">{r.dayTypeTag}</td>
                      <td className="p-2.5 font-bold text-purple-600 dark:text-purple-400">
                        {r.dailyCountTracking}
                      </td>
                      <td className="p-2.5 text-right font-sans">
                        <button
                          onClick={() => setEditingRoutine(r)}
                          className="p-1 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded mr-1"
                          title="Edit Routine"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteRoutine(r.id)}
                          className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                          title="Delete Routine"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  </tbody>
                </table>
              </div>
          )}

          {/* EVENT MASTER TABLE */}
          {activeMasterTab === 'events' && (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-2.5">Event ID</th>
                    <th className="p-2.5">Title</th>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Time</th>
                    <th className="p-2.5">Duration</th>
                    <th className="p-2.5">Day-Type Label</th>
                    <th className="p-2.5">Repeat</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                  {filteredEvents.map(evt => (
                    <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-2.5 text-slate-500">{evt.id}</td>
                      <td className="p-2.5 font-sans font-semibold text-slate-900 dark:text-white">
                        {evt.title}
                      </td>
                      <td className="p-2.5">{evt.date}</td>
                      <td className="p-2.5 font-bold text-emerald-600 dark:text-emerald-400">
                        {evt.time}
                      </td>
                      <td className="p-2.5">{evt.duration} mins</td>
                      <td className="p-2.5 capitalize">{evt.dayTypeLabel}</td>
                      <td className="p-2.5 capitalize">{evt.repeat || 'none'}</td>
                      <td className="p-2.5 text-right font-sans">
                        <button
                          onClick={() => setEditingEvent(evt)}
                          className="p-1 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded mr-1"
                          title="Edit Event"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteDayEvent(evt.id)}
                          className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                          title="Delete Event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredEvents.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-400 font-sans">
                        No events found.
                      </td>
                    </tr>
                  )}
                  </tbody>
                </table>
              </div>
          )}
        </div>
      </div>

      {/* Task Edit Modal */}
      {editingTask && (
        <EditTaskModal
          isOpen={!!editingTask}
          onClose={() => setEditingTask(null)}
          task={editingTask}
        />
      )}

      {/* Goal Edit Modal */}
      {editingGoal && (
        <EditGoalModal
          isOpen={!!editingGoal}
          onClose={() => setEditingGoal(null)}
          goal={editingGoal}
        />
      )}

      {/* Routine Edit Modal */}
      {editingRoutine && (
        <EditRoutineModal
          isOpen={!!editingRoutine}
          onClose={() => setEditingRoutine(null)}
          routine={editingRoutine}
        />
      )}

      {/* Event Edit Modal */}
      {editingEvent && (
        <EditEventModal
          isOpen={!!editingEvent}
          onClose={() => setEditingEvent(null)}
          event={editingEvent}
        />
      )}
    </div>
  );
};
