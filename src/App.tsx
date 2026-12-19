import React, { useState } from 'react';
import { PlannerProvider, usePlanner } from './context/PlannerContext';
import { Navbar } from './components/Navbar';
import { DailyExecutionDashboard } from './components/views/DailyExecutionDashboard';
import { GoalsView } from './components/views/GoalsView';
import { MultiHorizonView } from './components/views/MultiHorizonView';
import { MonthViewContainer } from './components/views/MonthViewContainer';
import { FutureMonthBudgetView } from './components/views/FutureMonthBudgetView';
import { VisualCalendarView } from './components/views/VisualCalendarView';
import { TimeAuditView } from './components/views/TimeAuditView';
import { NotesView } from './components/views/NotesView';
import { MasterView } from './components/views/MasterView';
import { NativeIOSBridge } from './components/NativeIOSBridge';

// Modals
import { AddTaskModal } from './components/modals/AddTaskModal';
import { AddGoalModal } from './components/modals/AddGoalModal';
import { AddRoutineModal } from './components/modals/AddRoutineModal';
import { AddEventModal } from './components/modals/AddEventModal';
import { MasterRepositoriesModal, MasterRepoTab } from './components/modals/MasterRepositoriesModal';
import { GoalDeletePromptModal } from './components/modals/GoalDeletePromptModal';
import { RolloverResultModal } from './components/modals/RolloverResultModal';
import { TaskCompleteModal } from './components/modals/TaskCompleteModal';
import { EditTaskModal } from './components/modals/EditTaskModal';
import { GistSyncModal } from './components/modals/GistSyncModal';
import { BackupRestoreModal } from './components/modals/BackupRestoreModal';
import { Goal, Task } from './types';

const MainLayout: React.FC = () => {
  const { activeTab } = usePlanner();

  // Modal Visibility State
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [addTaskInitialDate, setAddTaskInitialDate] = useState<string | undefined>(undefined);
  const [isAddGoalOpen, setIsAddGoalOpen] = useState(false);
  const [isAddRoutineOpen, setIsAddRoutineOpen] = useState(false);
  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [addEventInitialDate, setAddEventInitialDate] = useState<string | undefined>(undefined);

  const handleOpenAddTask = (date?: string) => {
    setAddTaskInitialDate(date);
    setIsAddTaskOpen(true);
  };

  const handleOpenAddEvent = (date?: string) => {
    setAddEventInitialDate(date);
    setIsAddEventOpen(true);
  };

  // Master Repositories Modal
  const [isMasterReposOpen, setIsMasterReposOpen] = useState(false);
  const [masterReposDefaultTab, setMasterReposDefaultTab] = useState<MasterRepoTab>('tasks');

  // Goal Deletion Confirmation with Data Integrity Protection
  const [goalToDelete, setGoalToDelete] = useState<Goal | null>(null);

  // Complete Task Prompt Modal (actual time logging)
  const [taskToComplete, setTaskToComplete] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isGistSyncOpen, setIsGistSyncOpen] = useState(false);
  const [isBackupRestoreOpen, setIsBackupRestoreOpen] = useState(false);

  const handleOpenMasterRepos = (tab: MasterRepoTab) => {
    setMasterReposDefaultTab(tab);
    setIsMasterReposOpen(true);
  };

  const handleOpenAddGoal = () => {
    setIsAddGoalOpen(true);
  };

  return (
    <div className="min-h-screen lg:h-full flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      {/* Top Persistent Bar (hidden in dedicated Master View) */}
      {activeTab !== 'master' && (
        <Navbar
          onOpenAddTask={() => handleOpenAddTask()}
          onOpenAddGoal={handleOpenAddGoal}
          onOpenAddRoutine={() => setIsAddRoutineOpen(true)}
          onOpenAddEvent={() => handleOpenAddEvent()}
          onOpenGistSync={() => setIsGistSyncOpen(true)}
          onOpenBackupRestore={() => setIsBackupRestoreOpen(true)}
        />
      )}

      {/* Main View Area */}
      <main className="flex-1 flex flex-col lg:min-h-0 lg:overflow-hidden">
        {activeTab === 'master' && (
          <MasterView
            onOpenAddTask={() => handleOpenAddTask()}
            onOpenAddGoal={handleOpenAddGoal}
            onOpenAddRoutine={() => setIsAddRoutineOpen(true)}
            onOpenAddEvent={() => handleOpenAddEvent()}
            onPromptCompleteTask={task => setTaskToComplete(task)}
          />
        )}

        {activeTab === 'exec' && (
          <DailyExecutionDashboard
            onOpenMasterRepos={handleOpenMasterRepos}
            onOpenAddTask={() => handleOpenAddTask()}
            onOpenAddGoal={handleOpenAddGoal}
            onOpenAddRoutine={() => setIsAddRoutineOpen(true)}
            onOpenAddEvent={() => handleOpenAddEvent()}
            onPromptCompleteTask={task => setTaskToComplete(task)}
            onEditTask={task => setEditingTask(task)}
          />
        )}

        {activeTab === 'goals' && (
          <GoalsView
            onOpenAddGoal={handleOpenAddGoal}
            onOpenGoalDeletePrompt={goal => setGoalToDelete(goal)}
          />
        )}

        {activeTab === 'week' && <MultiHorizonView />}

        {activeTab === 'month' && <MonthViewContainer />}

        {activeTab === 'budget' && (
          <FutureMonthBudgetView
            onOpenAddTask={() => handleOpenAddTask()}
            onOpenAddRoutine={() => setIsAddRoutineOpen(true)}
          />
        )}

        {activeTab === 'cal' && (
          <VisualCalendarView
            onOpenAddTask={date => handleOpenAddTask(date)}
            onOpenAddEvent={date => handleOpenAddEvent(date)}
          />
        )}

        {activeTab === 'audit' && <TimeAuditView />}

        {activeTab === 'notes' && <NotesView />}
      </main>

      {/* Global Modals */}
      <AddTaskModal
        isOpen={isAddTaskOpen}
        onClose={() => setIsAddTaskOpen(false)}
        initialDate={addTaskInitialDate}
        onOpenAddGoal={() => {
          setIsAddTaskOpen(false);
          setIsAddGoalOpen(true);
        }}
      />

      <AddGoalModal
        isOpen={isAddGoalOpen}
        onClose={() => setIsAddGoalOpen(false)}
      />

      <AddRoutineModal
        isOpen={isAddRoutineOpen}
        onClose={() => setIsAddRoutineOpen(false)}
      />

      <AddEventModal
        isOpen={isAddEventOpen}
        onClose={() => setIsAddEventOpen(false)}
        initialDate={addEventInitialDate}
      />

      <MasterRepositoriesModal
        isOpen={isMasterReposOpen}
        onClose={() => setIsMasterReposOpen(false)}
        defaultTab={masterReposDefaultTab}
        onOpenAddTask={() => {
          setIsMasterReposOpen(false);
          setIsAddTaskOpen(true);
        }}
        onOpenAddGoal={() => {
          setIsMasterReposOpen(false);
          handleOpenAddGoal();
        }}
        onOpenAddRoutine={() => {
          setIsMasterReposOpen(false);
          setIsAddRoutineOpen(true);
        }}
        onOpenAddEvent={() => {
          setIsMasterReposOpen(false);
          handleOpenAddEvent();
        }}
        onOpenGoalDeletePrompt={goal => {
          setIsMasterReposOpen(false);
          setGoalToDelete(goal);
        }}
      />

      <GoalDeletePromptModal
        isOpen={!!goalToDelete}
        onClose={() => setGoalToDelete(null)}
        goal={goalToDelete}
      />

      <TaskCompleteModal
        isOpen={!!taskToComplete}
        onClose={() => setTaskToComplete(null)}
        task={taskToComplete}
      />

      <EditTaskModal
        isOpen={!!editingTask}
        onClose={() => setEditingTask(null)}
        task={editingTask}
      />

      <GistSyncModal
        isOpen={isGistSyncOpen}
        onClose={() => setIsGistSyncOpen(false)}
      />

      <BackupRestoreModal
        isOpen={isBackupRestoreOpen}
        onClose={() => setIsBackupRestoreOpen(false)}
      />

      <RolloverResultModal />
      <NativeIOSBridge onPromptCompleteTask={task => setTaskToComplete(task)} />
    </div>
  );
};

export default function App() {
  return (
    <PlannerProvider>
      <MainLayout />
    </PlannerProvider>
  );
}
