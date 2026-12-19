import React from 'react';
import { usePlanner } from '../context/PlannerContext';
import { ActiveTab } from '../types';
import {
  CheckSquare,
  Target,
  CalendarDays,
  CalendarRange,
  PieChart,
  Calendar,
  Plus,
  RefreshCw,
  Moon,
  RotateCcw,
  Cloud,
  Database,
  StickyNote,
  Activity,
  LayoutGrid
} from 'lucide-react';

interface NavbarProps {
  onOpenAddTask: () => void;
  onOpenAddGoal: () => void;
  onOpenAddRoutine: () => void;
  onOpenAddEvent: () => void;
  onOpenGistSync: () => void;
  onOpenBackupRestore: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenAddTask,
  onOpenAddGoal,
  onOpenAddRoutine,
  onOpenAddEvent,
  onOpenGistSync,
  onOpenBackupRestore
}) => {
  const {
    activeTab,
    setActiveTab,
    syncEnabled,
    setSyncEnabled,
    executeRollover,
    resetToSampleData,
    gistConfig,
    gistSyncStatus
  } = usePlanner();

  const handleDropdownChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setActiveTab(e.target.value as ActiveTab);
  };

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'exec', label: 'Exec', icon: <CheckSquare className="w-4 h-4" /> },
    { id: 'goals', label: 'Goals', icon: <Target className="w-4 h-4" /> },
    { id: 'week', label: 'Week', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'month', label: 'Month', icon: <CalendarRange className="w-4 h-4" /> },
    { id: 'budget', label: 'Budget', icon: <PieChart className="w-4 h-4" /> },
    { id: 'cal', label: 'Cal', icon: <Calendar className="w-4 h-4" /> },
    { id: 'audit', label: 'Time Log', icon: <Activity className="w-4 h-4" /> },
    { id: 'notes', label: 'Notes', icon: <StickyNote className="w-4 h-4" /> },
    { id: 'master', label: 'Master View', icon: <LayoutGrid className="w-4 h-4" /> }
  ];

  return (
    <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-sm lg:sticky lg:top-0 z-30">
      {/* Top Banner with Product Title and View Selectors */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/60">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs sm:text-sm font-bold shadow-sm shrink-0">
            GT
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight leading-tight truncate">
              Goal-Driven Task Manager
            </h1>
            <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Reminder &amp; Time Planner &bull; BRD v1.1
            </p>
          </div>
        </div>

        {/* View Switcher Dropdown & 2-Way Sync Indicator */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="hidden md:flex items-center text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700">
            <span className="font-semibold text-slate-500 mr-1.5">VIEW:</span>
            <select
              value={activeTab}
              onChange={handleDropdownChange}
              className="bg-transparent font-medium text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="exec">Goals View / execution mode</option>
              <option value="goals">Goals Summary & Progress View</option>
              <option value="week">Week Horizon Matrix (W1-W5)</option>
              <option value="month">Month Operational Rollup & Build</option>
              <option value="budget">Future Month Budget (Month View #2)</option>
              <option value="cal">Visual Calendar (Google Cal Style)</option>
              <option value="audit">Time Audit &amp; Logging Report</option>
              <option value="notes">Notes &amp; Audit Trail</option>
              <option value="master">Master Focus View (Minimal)</option>
            </select>
          </div>

          {/* GitHub Secret Gist Cloud Sync Button */}
          <button
            onClick={onOpenGistSync}
            title="Configure GitHub Secret Gist Cloud Sync (for GitHub Pages & iOS Scriptable)"
            className={`flex items-center space-x-1 text-xs font-semibold px-2 sm:px-2.5 py-1.5 rounded-md border transition-colors ${
              gistSyncStatus === 'error'
                ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-700'
                : gistConfig.token && gistConfig.gistId
                ? 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-700'
                : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
            }`}
          >
            <Cloud className={`w-3.5 h-3.5 ${gistSyncStatus === 'syncing' ? 'animate-pulse' : ''}`} />
            <span className="hidden sm:inline">
              {gistSyncStatus === 'syncing'
                ? 'Syncing...'
                : gistConfig.token && gistConfig.gistId
                ? 'Gist Sync ON'
                : 'Gist Sync'}
            </span>
          </button>

          {/* Local Storage & Google Drive Backup / Restore */}
          <button
            onClick={onOpenBackupRestore}
            title="Backup & Restore data on Browser LocalStorage, JSON File, or Google Drive"
            className="flex items-center space-x-1 text-xs font-semibold px-2 sm:px-2.5 py-1.5 rounded-md border bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700 transition-colors"
          >
            <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden sm:inline">Backup</span>
          </button>

          {/* 2-Way Calendar Sync Status Button */}
          <button
            onClick={() => setSyncEnabled(!syncEnabled)}
            title="Bi-Directional Calendar Synchronization (FR-7.3)"
            className={`flex items-center space-x-1 text-xs font-semibold px-2 sm:px-2.5 py-1.5 rounded-md border transition-colors ${
              syncEnabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-700'
                : 'bg-slate-100 text-slate-500 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncEnabled ? 'animate-spin-once' : ''}`} />
            <span className="hidden sm:inline">{syncEnabled ? '[⇄ 2-Way ON]' : '[⇄ 2-Way OFF]'}</span>
            <span className="sm:hidden">{syncEnabled ? '2W' : 'Off'}</span>
          </button>

          {/* End-of-Day Rollover Trigger Button */}
          <button
            onClick={() => executeRollover()}
            title="Simulate 00:00 End-of-Day Rollover (FR-1.2, Section 4.1)"
            className="flex items-center space-x-1 text-xs font-medium px-2 sm:px-2.5 py-1.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800 transition-colors shadow-sm"
          >
            <Moon className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            <span className="hidden sm:inline">Simulate 00:00 Rollover</span>
            <span className="sm:hidden">Rollover</span>
          </button>

          {/* Reset Seed Data */}
          <button
            onClick={resetToSampleData}
            title="Reset to BRD Initial Demo State"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tabs & Quick Action Buttons */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2">
        {/* Navigation Tabs */}
        <div className="w-full lg:w-auto overflow-x-auto flex items-center space-x-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 px-2 hidden md:inline shrink-0">
            Tabs:
          </span>
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-1 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* FR-1.1 Quick-Action Top Bar: [+] Add Task, [+] Add Goal, [+] Add Routine, [+] Add Event */}
        <div className="w-full lg:w-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            onClick={onOpenAddTask}
            className="flex items-center space-x-1 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white px-2.5 sm:px-3 py-1.5 rounded-md shadow-sm transition-all"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Task</span>
          </button>
          <button
            onClick={onOpenAddGoal}
            className="flex items-center space-x-1 text-xs font-medium bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800 px-2.5 sm:px-3 py-1.5 rounded-md transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Goal</span>
          </button>
          <button
            onClick={onOpenAddRoutine}
            className="flex items-center space-x-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 px-2.5 py-1.5 rounded-md transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Routine</span>
          </button>
          <button
            onClick={onOpenAddEvent}
            className="flex items-center space-x-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 px-2.5 py-1.5 rounded-md transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Event</span>
          </button>
        </div>
      </div>
    </header>
  );
};
