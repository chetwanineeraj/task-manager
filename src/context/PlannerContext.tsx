import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createSecretGist,
  fetchGistState,
  GistSyncConfig,
  pushGistState,
  SyncedPlannerPayload
} from '../utils/gistSync';
import {
  parseBackupPayload,
  PlannerBackupPayload,
  saveLocalSnapshot
} from '../utils/backupUtils';
import { BarkConfig, DEFAULT_BARK_CONFIG, sendBarkPush } from '../utils/barkNotify';
import {
  Goal,
  Task,
  TaskStatus,
  Routine,
  DayEvent,
  DayType,
  DayTypeFilter,
  ExternalCalendarEvent,
  SyncLogEntry,
  ActiveTab,
  Note,
  GapLogEntry
} from '../types';
import {
  INITIAL_GOALS,
  INITIAL_ROUTINES,
  INITIAL_TASKS,
  INITIAL_DAY_EVENTS,
  INITIAL_DAY_CLASSIFICATIONS,
  INITIAL_EXTERNAL_EVENTS
} from '../data/initialData';
import {
  clampDateTimeToMinDate,
  computeEndDateTime,
  extractTimePart,
  findNextMatchingDate,
  formatDate,
  getTodayDateStr,
  getYesterdayDateStr,
  isReminderForDate,
  isTaskCompletedOnDate,
  isTaskRepeating,
  isTaskScheduledOnDate,
  isTaskSkippedOnDate,
  parseTimeToMinutes,
  resolveDayType,
  splitEffortIntoTaskDurations
} from '../utils/dateUtils';
import { EffectiveRange } from '../types';

interface RolloverResult {
  rolledTasks: { id: string; title: string; fromDate: string; toDate: string }[];
  closedMilestones: { id: string; title: string }[];
  anchoredReminders: { id: string; title: string }[];
}

interface PlannerContextType {
  // Navigation & Active View
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  viewDropdownSelection: string;
  setViewDropdownSelection: (val: string) => void;

  // Master Repositories
  goals: Goal[];
  tasks: Task[];
  routines: Routine[];
  dayEvents: DayEvent[];
  dayClassifications: Record<string, DayType>;
  syncEnabled: boolean;
  setSyncEnabled: (enabled: boolean) => void;
  externalEvents: ExternalCalendarEvent[];
  syncLogs: SyncLogEntry[];
  notes: Note[];
  gapLogs: GapLogEntry[];
  openGapStartTime: string | null;

  // Note & Gap Audit Actions
  addNote: (note: {
    content: string;
    noteType?: 'general' | 'task';
    taskId?: string;
    taskTitle?: string;
    goalId?: string;
    goalName?: string;
    source?: 'web' | 'iphone_shortcut';
  }) => Note;
  deleteNote: (id: string) => void;
  clearGapLogs: () => void;

  // Task Actions
  addTask: (task: Omit<Task, 'id' | 'order' | 'status' | 'loggedTimeMinutes'>) => Task;
  updateTask: (id: string, updates: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  completeTask: (id: string, actualMinutes?: number, targetDateStr?: string) => void;
  skipTask: (id: string, targetDateStr?: string) => void;
  reorderTasks: (reorderedTasks: Task[]) => void;
  moveTaskUp: (id: string) => void;
  moveTaskDown: (id: string) => void;
  sortQueueByTime: () => void;
  pushInventoryTaskToQueue: (id: string) => void;
  promoteTaskToFocus: (id: string) => void;
  returnTaskToQueue: (id: string) => void;
  returnTaskToInventory: (id: string) => void;
  startTaskTimer: (id: string) => void;
  pauseTaskTimer: (id: string) => void;
  resetTaskTimer: (id: string) => void;
  
  // Goal Actions
  addGoal: (goal: Omit<Goal, 'id' | 'completionPercentage'>) => Goal;
  updateGoal: (id: string, updates: Partial<Goal>) => void;
  deleteGoal: (id: string, taskAction: 'reassign' | 'archive', newGoalId?: string) => void;

  // Routine Actions
  addRoutine: (routine: Omit<Routine, 'id' | 'dailyCountTracking'>) => Routine;
  updateRoutine: (id: string, updates: Partial<Routine>) => void;
  deleteRoutine: (id: string) => void;
  incrementRoutineCount: (id: string) => void;
  completeRoutine: (id: string, targetDateStr?: string) => void;

  // Day Event Actions
  addDayEvent: (event: Omit<DayEvent, 'id'>) => DayEvent;
  updateDayEvent: (id: string, updates: Partial<DayEvent>) => void;
  deleteDayEvent: (id: string) => void;

  // Day Classification & Calendar Build
  setDayClassification: (dates: string[], type: DayType) => void;

  // Rollover Engine
  executeRollover: () => RolloverResult;
  lastRolloverResult: RolloverResult | null;
  clearRolloverResult: () => void;

  // 2-Way Sync Engine
  simulateExternalEventChange: (eventId: string, newStart: string, newEnd: string, newTitle?: string) => void;
  simulateExternalEventDelete: (eventId: string) => void;
  simulateExternalEventCreate: (title: string, start: string, end: string) => void;

  // Computed Properties for Daily Execution
  completedTasks: Task[];
  completedRoutinesToday: Routine[];
  inventoryTasks: Task[];
  previousTask: Task | null;
  currentTask: Task | null;
  concurrentFocusTasks: Task[];
  upNextTask: Task | null;
  nextInQueue: Task[];
  currentDate: string;
  currentDayType: DayType;

  // GitHub Secret Gist Cloud Sync
  gistConfig: GistSyncConfig;
  setGistConfig: React.Dispatch<React.SetStateAction<GistSyncConfig>>;
  gistSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  gistSyncError: string | null;
  syncPullFromGist: (override?: GistSyncConfig, force?: boolean) => Promise<void>;
  syncPushToGist: (override?: GistSyncConfig) => Promise<void>;
  createAndBindSecretGist: (token: string) => Promise<string>;

  // Bark iOS Push Notifications
  barkConfig: BarkConfig;
  setBarkConfig: React.Dispatch<React.SetStateAction<BarkConfig>>;
  sendBarkNotification: (title: string, body: string, level?: 'active' | 'timeSensitive' | 'passive' | 'critical') => Promise<boolean>;

  // Backup & Restore (Local Storage & Google Drive)
  buildBackupPayload: (createdAt?: string) => PlannerBackupPayload;
  restoreBackupPayload: (
    input: unknown,
    options?: { autoSavePreRestore?: boolean }
  ) => PlannerBackupPayload;

  // Reset helper
  resetToSampleData: () => void;
}

const PlannerContext = createContext<PlannerContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'goal_driven_planner_state_v1';

export const PlannerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Navigation
  const [activeTab, setActiveTab] = useState<ActiveTab>('exec');
  const [viewDropdownSelection, setViewDropdownSelection] = useState<string>('Goals View / execution mode');

  // Master Repositories
  const [goals, setGoals] = useState<Goal[]>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_goals`);
    return saved ? JSON.parse(saved) : INITIAL_GOALS;
  });

  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_tasks`);
    if (!saved) return INITIAL_TASKS;
    try {
      const parsed: Task[] = JSON.parse(saved);
      const fallbackDate = getTodayDateStr();
      // Migrate any previously completed repeating task into per-date completion tracking
      return parsed.map(t => {
        if (!t.isPastSnapshot && isTaskRepeating(t) && t.status === 'completed') {
          const completedDate =
            t.completedAt?.split(' ')[0] ||
            t.sdt?.split(' ')[0] ||
            fallbackDate;
          const loggedMinutes = t.loggedTimeMinutes || t.estimatedDuration || t.reminder?.durationMinutes || 0;
          const completedDates = Array.from(new Set([...(t.completedDates || []), completedDate]));
          const completionLogs = [
            ...(t.completionLogs || []).filter(l => l.date !== completedDate),
            {
              date: completedDate,
              loggedMinutes,
              completedAt: t.completedAt || `${completedDate} 12:00`
            }
          ];
          return {
            ...t,
            status: 'pending' as TaskStatus,
            completedDates,
            completionLogs,
            effectiveFrom: t.effectiveFrom || completedDate
          };
        }
        return t;
      });
    } catch {
      return INITIAL_TASKS;
    }
  });

  const [routines, setRoutines] = useState<Routine[]>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_routines`);
    if (saved) {
      try {
        const parsed: Routine[] = JSON.parse(saved);
        return parsed.map(r => {
          // For user-created routines (numeric timestamp IDs) added before startDate support,
          // derive startDate/effectiveFrom from their creation timestamp so they don't backfill past dates.
          let derivedStart = r.startDate;
          if (!derivedStart && !r.isPastSnapshot && /^routine-\d{10,}$/.test(r.id)) {
            const ts = Number(r.id.replace('routine-', ''));
            if (!Number.isNaN(ts) && ts > 0) {
              derivedStart = formatDate(new Date(ts));
            }
          }
          return {
            ...r,
            startDate: derivedStart,
            effectiveFrom: r.effectiveFrom || derivedStart,
            time:
              r.time ||
              (r.name.toLowerCase().includes('morning')
                ? '07:00'
                : r.name.toLowerCase().includes('gym')
                ? '19:00'
                : r.name.toLowerCase().includes('inbox')
                ? '12:00'
                : r.name.toLowerCase().includes('code')
                ? '15:00'
                : '20:00')
          };
        });
      } catch {
        return INITIAL_ROUTINES;
      }
    }
    return INITIAL_ROUTINES;
  });

  const [dayEvents, setDayEvents] = useState<DayEvent[]>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_events`);
    return saved ? JSON.parse(saved) : INITIAL_DAY_EVENTS;
  });

  const [dayClassifications, setDayClassifications] = useState<Record<string, DayType>>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_classifications`);
    return saved ? JSON.parse(saved) : INITIAL_DAY_CLASSIFICATIONS;
  });

  const [syncEnabled, setSyncEnabled] = useState<boolean>(true);
  
  const [externalEvents, setExternalEvents] = useState<ExternalCalendarEvent[]>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_ext_events`);
    return saved ? JSON.parse(saved) : INITIAL_EXTERNAL_EVENTS;
  });

  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [lastRolloverResult, setLastRolloverResult] = useState<RolloverResult | null>(null);
  const [notes, setNotes] = useState<Note[]>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_notes`);
    try {
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [gapLogs, setGapLogs] = useState<GapLogEntry[]>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_gap_logs`);
    try {
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [openGapStartTime, setOpenGapStartTime] = useState<string | null>(() => {
    return localStorage.getItem(`${LOCAL_STORAGE_KEY}_open_gap_start`) || null;
  });

  const [gistConfig, setGistConfig] = useState<GistSyncConfig>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_gist_config`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // ignore invalid saved config
      }
    }
    return { token: '', gistId: '', autoSync: true };
  });
  const [gistSyncStatus, setGistSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [gistSyncError, setGistSyncError] = useState<string | null>(null);
  const [barkConfig, setBarkConfig] = useState<BarkConfig>(() => {
    const saved = localStorage.getItem(`${LOCAL_STORAGE_KEY}_bark_config`);
    if (saved) {
      try {
        return { ...DEFAULT_BARK_CONFIG, ...JSON.parse(saved) };
      } catch {
        // ignore invalid saved config
      }
    }
    return DEFAULT_BARK_CONFIG;
  });

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_bark_config`, JSON.stringify(barkConfig));
  }, [barkConfig]);

  const sendBarkNotification = useCallback(
    async (
      title: string,
      body: string,
      level: 'active' | 'timeSensitive' | 'passive' | 'critical' = 'timeSensitive'
    ) => {
      return sendBarkPush(barkConfig, {
        title,
        body,
        level,
        url: typeof window !== 'undefined' ? window.location.href : undefined
      });
    },
    [barkConfig]
  );

  const hasMountedSyncRef = useRef(false);
  const isApplyingRemoteRef = useRef(false);
  const isPushingRef = useRef(false);
  const gistConfigRef = useRef<GistSyncConfig>(gistConfig);
  gistConfigRef.current = gistConfig;
  const lastSyncedUpdatedAtRef = useRef<string>(gistConfig.lastSyncedAt || '');
  const lastSyncedContentHashRef = useRef<string>('');

  const serializeSyncContent = (data: {
    goals: Goal[];
    tasks: Task[];
    routines: Routine[];
    dayEvents: DayEvent[];
    dayClassifications: Record<string, DayType>;
    notes?: Note[];
    gapLogs?: GapLogEntry[];
  }) =>
    JSON.stringify({
      goals: data.goals,
      tasks: data.tasks,
      routines: data.routines,
      dayEvents: data.dayEvents,
      dayClassifications: data.dayClassifications,
      notes: data.notes || [],
      gapLogs: data.gapLogs || []
    });

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_gist_config`, JSON.stringify(gistConfig));
  }, [gistConfig]);

  // Save to localStorage on change
  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_goals`, JSON.stringify(goals));
  }, [goals]);

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_tasks`, JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_routines`, JSON.stringify(routines));
  }, [routines]);

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_events`, JSON.stringify(dayEvents));
  }, [dayEvents]);

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_classifications`, JSON.stringify(dayClassifications));
  }, [dayClassifications]);

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_ext_events`, JSON.stringify(externalEvents));
  }, [externalEvents]);

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_notes`, JSON.stringify(notes));
  }, [notes]);

  useEffect(() => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY}_gap_logs`, JSON.stringify(gapLogs));
  }, [gapLogs]);

  useEffect(() => {
    if (openGapStartTime) {
      localStorage.setItem(`${LOCAL_STORAGE_KEY}_open_gap_start`, openGapStartTime);
    } else {
      localStorage.removeItem(`${LOCAL_STORAGE_KEY}_open_gap_start`);
    }
  }, [openGapStartTime]);

  const buildSyncPayload = useCallback(
    (updatedAt: string = new Date().toISOString()): SyncedPlannerPayload => ({
      version: 1,
      updatedAt,
      goals,
      tasks,
      routines,
      dayEvents,
      dayClassifications,
      notes,
      gapLogs
    }),
    [goals, tasks, routines, dayEvents, dayClassifications, notes, gapLogs]
  );

  const syncPullFromGist = useCallback(
    async (override?: GistSyncConfig, force: boolean = false) => {
      const cfg = override || gistConfigRef.current;
      if (!cfg.token.trim() || !cfg.gistId.trim()) return;
      if (isPushingRef.current && !force) return;

      setGistSyncStatus('syncing');
      setGistSyncError(null);
      try {
        const remote = await fetchGistState(cfg.token, cfg.gistId);
        const remoteTime = remote.updatedAt || '';
        const shouldApply = force || !lastSyncedUpdatedAtRef.current || remoteTime > lastSyncedUpdatedAtRef.current;
        const syncedAt = remoteTime || new Date().toISOString();

        if (shouldApply) {
          const nextGoals = remote.goals || [];
          const nextTasks = remote.tasks || [];
          const nextRoutines = remote.routines || [];
          const nextDayEvents = remote.dayEvents || [];
          const nextClassifications = remote.dayClassifications || {};
          const nextNotes = remote.notes || [];
          const nextGapLogs = remote.gapLogs || [];

          lastSyncedContentHashRef.current = serializeSyncContent({
            goals: nextGoals,
            tasks: nextTasks,
            routines: nextRoutines,
            dayEvents: nextDayEvents,
            dayClassifications: nextClassifications,
            notes: nextNotes,
            gapLogs: nextGapLogs
          });
          lastSyncedUpdatedAtRef.current = syncedAt;
          isApplyingRemoteRef.current = true;
          setGoals(nextGoals);
          setTasks(nextTasks);
          setRoutines(nextRoutines);
          setDayEvents(nextDayEvents);
          setDayClassifications(nextClassifications);
          setNotes(nextNotes);
          setGapLogs(nextGapLogs);
          window.setTimeout(() => {
            isApplyingRemoteRef.current = false;
          }, 50);
        }

        setGistConfig(prev => {
          const sameCreds =
            !override ||
            (prev.token === cfg.token && prev.gistId === cfg.gistId && prev.autoSync === cfg.autoSync);
          if (sameCreds && prev.lastSyncedAt === syncedAt) return prev;
          return {
            ...prev,
            ...(override ? { token: cfg.token, gistId: cfg.gistId, autoSync: cfg.autoSync } : {}),
            lastSyncedAt: syncedAt
          };
        });
        setGistSyncStatus('synced');
      } catch (err: any) {
        setGistSyncStatus('error');
        setGistSyncError(err?.message || 'Failed to pull from Secret Gist');
        if (override) throw err;
      }
    },
    []
  );

  const syncPushToGist = useCallback(
    async (override?: GistSyncConfig) => {
      const cfg = override || gistConfigRef.current;
      if (!cfg.token.trim() || !cfg.gistId.trim()) return;
      if (isPushingRef.current) return;

      const contentHash = serializeSyncContent({
        goals,
        tasks,
        routines,
        dayEvents,
        dayClassifications,
        notes,
        gapLogs
      });
      if (!override && contentHash === lastSyncedContentHashRef.current) {
        return;
      }

      isPushingRef.current = true;
      setGistSyncStatus('syncing');
      setGistSyncError(null);
      try {
        const nowIso = new Date().toISOString();
        const payload = buildSyncPayload(nowIso);
        await pushGistState(cfg.token, cfg.gistId, payload);
        lastSyncedUpdatedAtRef.current = nowIso;
        lastSyncedContentHashRef.current = contentHash;
        setGistConfig(prev => ({
          ...prev,
          ...(override ? { token: cfg.token, gistId: cfg.gistId, autoSync: cfg.autoSync } : {}),
          lastSyncedAt: nowIso
        }));
        setGistSyncStatus('synced');
      } catch (err: any) {
        setGistSyncStatus('error');
        setGistSyncError(err?.message || 'Failed to push to Secret Gist');
        if (override) throw err;
      } finally {
        isPushingRef.current = false;
      }
    },
    [goals, tasks, routines, dayEvents, dayClassifications, notes, gapLogs, buildSyncPayload]
  );

  const createAndBindSecretGist = useCallback(
    async (token: string): Promise<string> => {
      const cleanToken = token.trim();
      if (!cleanToken) throw new Error('GitHub Personal Access Token is required.');

      setGistSyncStatus('syncing');
      setGistSyncError(null);
      try {
        const nowIso = new Date().toISOString();
        const payload = buildSyncPayload(nowIso);
        const { gistId } = await createSecretGist(cleanToken, payload);
        lastSyncedUpdatedAtRef.current = nowIso;
        lastSyncedContentHashRef.current = serializeSyncContent(payload);
        setGistConfig({
          token: cleanToken,
          gistId,
          autoSync: true,
          lastSyncedAt: nowIso
        });
        setGistSyncStatus('synced');
        return gistId;
      } catch (err: any) {
        setGistSyncStatus('error');
        setGistSyncError(err?.message || 'Failed to create Secret Gist');
        throw err;
      }
    },
    [buildSyncPayload]
  );

  // Auto-push local changes to Secret Gist (debounced)
  useEffect(() => {
    if (!hasMountedSyncRef.current) {
      hasMountedSyncRef.current = true;
      return;
    }
    if (isApplyingRemoteRef.current) return;
    const cfg = gistConfigRef.current;
    if (!cfg.autoSync || !cfg.token.trim() || !cfg.gistId.trim()) return;

    const currentHash = serializeSyncContent({
      goals,
      tasks,
      routines,
      dayEvents,
      dayClassifications,
      notes,
      gapLogs
    });
    if (currentHash === lastSyncedContentHashRef.current) return;

    const timer = window.setTimeout(() => {
      syncPushToGist();
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [goals, tasks, routines, dayEvents, dayClassifications, notes, gapLogs, syncPushToGist]);

  // Auto-pull remote changes (e.g. pushed from iOS Scriptable) on load, focus, and every 30s
  useEffect(() => {
    if (!gistConfig.autoSync || !gistConfig.token.trim() || !gistConfig.gistId.trim()) return;

    syncPullFromGist(undefined, false);
    const intervalId = window.setInterval(() => {
      syncPullFromGist(undefined, false);
    }, 30000);

    const handleFocus = () => {
      syncPullFromGist(undefined, false);
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [gistConfig.autoSync, gistConfig.token, gistConfig.gistId, syncPullFromGist]);

  // Sync Dropdown with Tab
  useEffect(() => {
    if (activeTab === 'exec') setViewDropdownSelection('Goals View / execution mode');
    else if (activeTab === 'goals') setViewDropdownSelection('Goals Summary & Progress View');
    else if (activeTab === 'week') setViewDropdownSelection('Week Horizon Matrix (W1-W5)');
    else if (activeTab === 'month') setViewDropdownSelection('Month View (Operational Rollup & Build)');
    else if (activeTab === 'budget') setViewDropdownSelection('Future Month Budget Planner (Month #2)');
    else if (activeTab === 'cal') setViewDropdownSelection('Visual Google Calendar Grid');
    else if (activeTab === 'notes') setViewDropdownSelection('Notes & Audit Trail');
  }, [activeTab]);

  const addNote: PlannerContextType['addNote'] = ({
    content,
    noteType = 'general',
    taskId,
    taskTitle,
    goalId,
    goalName,
    source = 'web'
  }) => {
    const nowIso = new Date().toISOString();
    const resolvedGoalName =
      goalName || (goalId ? goals.find(g => g.id === goalId)?.name : undefined);
    const newNote: Note = {
      id: 'note-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      content: content.trim(),
      createdAt: nowIso,
      noteType,
      taskId,
      taskTitle,
      goalId,
      goalName: resolvedGoalName,
      source
    };
    setNotes(prev => [newNote, ...prev]);
    return newNote;
  };

  const deleteNote = (id: string) => {
    setNotes(prev => prev.filter(n => n.id !== id));
  };

  const clearGapLogs = () => {
    setGapLogs([]);
  };

  const addSyncLog = (entry: Omit<SyncLogEntry, 'id' | 'timestamp'>) => {
    const newEntry: SyncLogEntry = {
      ...entry,
      id: 'log-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toLocaleTimeString()
    };
    setSyncLogs(prev => [newEntry, ...prev.slice(0, 49)]); // keep last 50
  };

  // Add Task with automatic Outbound 2-Way Sync
  const addTask = (taskData: Omit<Task, 'id' | 'order' | 'status' | 'loggedTimeMinutes'>): Task => {
    const id = 'task-' + Date.now();
    const todayStr = getTodayDateStr();
    const nowIso = new Date().toISOString();
    const linkedGoal = taskData.goalId ? goals.find(g => g.id === taskData.goalId) : undefined;
    const resolvedIsShadow =
      taskData.isShadow !== undefined ? taskData.isShadow : Boolean(linkedGoal?.isShadow);
    const resolvedAutoPush =
      taskData.autoPush !== undefined ? taskData.autoPush : Boolean(linkedGoal?.autoPush);
    const resolvedReminder = taskData.reminder?.enabled
      ? { ...taskData.reminder, isUrgent: true, autoPush: taskData.reminder.autoPush ?? resolvedAutoPush }
      : taskData.reminder;

    const newTask: Task = {
      ...taskData,
      isShadow: resolvedIsShadow,
      autoPush: resolvedAutoPush,
      reminder: resolvedReminder,
      id,
      order: tasks.length + 1,
      status: 'pending',
      loggedTimeMinutes: 0,
      pushedToActiveAt: nowIso,
      lastUpdated: nowIso
    };

    // If Push to Calendar enabled, create external calendar event immediately
    const hadExplicitSdt = Boolean(newTask.sdt?.trim());
    const cleanSdt = newTask.sdt?.trim() || `${todayStr} 10:00`;
    const cleanEdt = newTask.edt?.trim() || `${todayStr} 11:00`;
    newTask.sdt = cleanSdt;
    newTask.edt = cleanEdt;

    const todayDayType = resolveDayType(todayStr, dayClassifications);
    if ((resolvedAutoPush || resolvedReminder?.autoPush) && isTaskScheduledOnDate(newTask, todayStr, todayDayType)) {
      newTask.status = 'in_progress';
      newTask.startedAt = nowIso;
    }

    if (isTaskRepeating(newTask)) {
      const sdtDate = cleanSdt.split(' ')[0] || cleanSdt.split('T')[0] || todayStr;
      if (!newTask.effectiveFrom) {
        newTask.effectiveFrom = hadExplicitSdt ? sdtDate : todayStr;
      }
      if (newTask.reminder?.enabled && !newTask.reminder.date) {
        newTask.reminder = { ...newTask.reminder, date: newTask.effectiveFrom };
      }
    }

    if (newTask.pushToCalendar && syncEnabled) {
      const extId = 'ext-' + id;
      newTask.externalEventId = extId;
      const newExtEvent: ExternalCalendarEvent = {
        id: extId,
        title: newTask.title,
        start: cleanSdt.replace(' ', 'T'),
        end: cleanEdt.replace(' ', 'T'),
        description: newTask.description,
        syncedWithTaskId: id,
        source: 'google_calendar',
        updatedAt: new Date().toISOString()
      };
      setExternalEvents(prev => [...prev, newExtEvent]);
      addSyncLog({
        direction: 'outbound',
        entityType: 'task',
        title: newTask.title,
        action: 'create',
        status: 'synced',
        details: `Pushed new task "${newTask.title}" to external Google Calendar (Event ID: ${extId})`
      });
    }

    setTasks(prev => [...prev, newTask]);
    return newTask;
  };

  // Shared helper: preserves pre-edit schedule/calendar for dates before today by storing a frozen snapshot
  // bounded to yesterday, and scopes the edited item to today & future dates only.
  const applyForwardOnlyUpdate = <T extends { id: string } & EffectiveRange>(
    items: T[],
    id: string,
    hasPastPresence: (existing: T) => boolean,
    buildUpdated: (existing: T, todayStr: string) => T
  ): T[] => {
    const todayStr = getTodayDateStr();
    const yesterdayStr = getYesterdayDateStr();
    const target = items.find(item => item.id === id && !item.isPastSnapshot);
    if (!target) return items;

    const alreadyScopedForward = !!(target.effectiveFrom && target.effectiveFrom >= todayStr);
    const needsSnapshot = !alreadyScopedForward && hasPastPresence(target);

    const updatedItem = buildUpdated(target, todayStr);
    if (needsSnapshot || alreadyScopedForward) {
      updatedItem.effectiveFrom = target.effectiveFrom && target.effectiveFrom >= todayStr ? target.effectiveFrom : todayStr;
    }

    const nextItems = items.map(item => (item.id === id ? updatedItem : item));

    if (needsSnapshot) {
      const snapshot: T = {
        ...target,
        id: `${target.id}__hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        effectiveUntil: yesterdayStr,
        isPastSnapshot: true
      };
      nextItems.push(snapshot);
    }

    return nextItems;
  };

  // Update Task with automatic Outbound 2-Way Sync & forward-only calendar preservation
  const updateTask = (id: string, updates: Partial<Task>) => {
    const todayStr = getTodayDateStr();

    const taskHasPastPresence = (t: Task): boolean => {
      const taskDate = (t.sdt || '').split(' ')[0] || (t.sdt || '').split('T')[0];
      if (taskDate && taskDate < todayStr) return true;
      if (t.reminder?.enabled) {
        if (t.reminder.frequency !== 'once') return true;
        if (!t.reminder.date || t.reminder.date < todayStr) return true;
      }
      return false;
    };

    const existing = tasks.find(t => t.id === id && !t.isPastSnapshot);
    if (!existing) return;

    const buildUpdatedTask = (t: Task, minDateStr: string): Task => {
      const merged: Task = {
        ...t,
        ...updates,
        lastUpdated: new Date().toISOString()
      };

      // Prevent edits on current date from altering past calendar dates
      if (merged.sdt) {
        merged.sdt = clampDateTimeToMinDate(merged.sdt, minDateStr);
      }
      if (merged.edt) {
        merged.edt = clampDateTimeToMinDate(merged.edt, minDateStr);
      }
      if (merged.reminder?.enabled && merged.reminder.frequency === 'once' && merged.reminder.date) {
        merged.reminder = {
          ...merged.reminder,
          date: clampDateTimeToMinDate(merged.reminder.date, minDateStr) || merged.reminder.date
        };
      }
      return merged;
    };

    const updatedPreview = buildUpdatedTask(existing, todayStr);

    // Outbound Sync: If task is pushed to calendar and sync is enabled
    if (syncEnabled && (updatedPreview.pushToCalendar || existing.pushToCalendar)) {
      if (updatedPreview.pushToCalendar) {
        const extId = updatedPreview.externalEventId || 'ext-' + id;
        updatedPreview.externalEventId = extId;
        setExternalEvents(extPrev => {
          const existingExt = extPrev.find(e => e.id === extId || e.syncedWithTaskId === id);
          const updatedSdt = (updatedPreview.sdt || `${todayStr} 10:00`).replace(' ', 'T');
          const updatedEdt = (updatedPreview.edt || `${todayStr} 11:00`).replace(' ', 'T');
          if (existingExt) {
            return extPrev.map(e =>
              e.id === existingExt.id
                ? {
                    ...e,
                    title: updatedPreview.title,
                    start: updatedSdt,
                    end: updatedEdt,
                    description: updatedPreview.description,
                    updatedAt: new Date().toISOString()
                  }
                : e
            );
          }
          return [
            ...extPrev,
            {
              id: extId,
              title: updatedPreview.title,
              start: updatedSdt,
              end: updatedEdt,
              description: updatedPreview.description,
              syncedWithTaskId: id,
              source: 'google_calendar',
              updatedAt: new Date().toISOString()
            }
          ];
        });
        addSyncLog({
          direction: 'outbound',
          entityType: 'task',
          title: updatedPreview.title,
          action: 'update',
          status: 'synced',
          details: `Updated external calendar event "${updatedPreview.title}" at ${updatedPreview.sdt || todayStr}`
        });
      } else if (!updatedPreview.pushToCalendar && existing.pushToCalendar && existing.externalEventId) {
        setExternalEvents(extPrev => extPrev.filter(e => e.id !== existing.externalEventId));
        addSyncLog({
          direction: 'outbound',
          entityType: 'task',
          title: existing.title,
          action: 'delete',
          status: 'synced',
          details: `Removed task "${existing.title}" from external calendar (Push to Calendar unchecked)`
        });
      }
    }

    setTasks(prev =>
      applyForwardOnlyUpdate(prev, id, taskHasPastPresence, (t, minDateStr) => {
        const next = buildUpdatedTask(t, minDateStr);
        if (updatedPreview.externalEventId) {
          next.externalEventId = updatedPreview.externalEventId;
        }
        return next;
      })
    );
  };

  // Delete Task (preserves past calendar days if task had past presence)
  const deleteTask = (id: string) => {
    const t = tasks.find(item => item.id === id && !item.isPastSnapshot);
    if (!t) return;

    if (t.externalEventId && syncEnabled) {
      setExternalEvents(prev => prev.filter(e => e.id !== t.externalEventId));
      addSyncLog({
        direction: 'outbound',
        entityType: 'task',
        title: t.title,
        action: 'delete',
        status: 'synced',
        details: `Deleted task "${t.title}" and purged external calendar event`
      });
    }

    const todayStr = getTodayDateStr();
    const yesterdayStr = getYesterdayDateStr();
    const taskDate = (t.sdt || '').split(' ')[0] || (t.sdt || '').split('T')[0];
    const hasPastPresence =
      Boolean(taskDate && taskDate < todayStr) ||
      Boolean(t.effectiveFrom && t.effectiveFrom < todayStr) ||
      Boolean(t.completedDates && t.completedDates.length > 0) ||
      Boolean(t.completionLogs && t.completionLogs.length > 0) ||
      Boolean(t.reminder?.enabled && (t.reminder.frequency !== 'once' || !t.reminder.date || t.reminder.date < todayStr));

    if (hasPastPresence) {
      setTasks(prev =>
        prev.map(item =>
          item.id === id
            ? {
                ...item,
                status: 'archived' as TaskStatus,
                effectiveUntil: yesterdayStr,
                isPastSnapshot: true,
                timerStartedAt: undefined,
                lastUpdated: new Date().toISOString()
              }
            : item
        )
      );
    } else {
      setTasks(prev => prev.filter(item => item.id !== id));
    }
  };

  const rollUpGoalCompletion = (goalId: string | undefined, loggedDuration: number) => {
    if (!goalId) return;
    setGoals(prevGoals =>
      prevGoals.map(g => {
        if (g.id !== goalId) return g;

        const addedHours = loggedDuration / 60;
        const newLoggedHours = (g.loggedHours || 0) + addedHours;
        const newCompletedTasks = (g.completedTasksCount || 0) + 1;
        const newCurrentUnits = (g.currentUnits || 0) + 1;
        const newWeeklyCount = (g.currentWeeklyCount || 0) + 1;

        let newPct = g.completionPercentage;
        if (g.metricType === 'unit_ratio' && g.targetUnits) {
          newPct = Math.min(100, Math.round((newCurrentUnits / g.targetUnits) * 100));
        } else if (g.metricType === 'dual_effort_tasks') {
          const taskPct = g.targetTasks ? (newCompletedTasks / g.targetTasks) * 50 : 25;
          const hourPct = g.targetHours ? (newLoggedHours / g.targetHours) * 50 : 25;
          newPct = Math.min(100, Math.round(taskPct + hourPct));
        } else if (g.metricType === 'cadence_percentage' && g.cadencePerWeek) {
          newPct = Math.min(100, Math.round((newWeeklyCount / g.cadencePerWeek) * 100));
        }

        return {
          ...g,
          loggedHours: parseFloat(newLoggedHours.toFixed(1)),
          completedTasksCount: newCompletedTasks,
          currentUnits: newCurrentUnits,
          currentWeeklyCount: newWeeklyCount,
          completionPercentage: newPct
        };
      })
    );
  };

  const stopAndAccumulateTaskTimer = (t: Task, nowIso: string): Task => {
    if (!t.timerStartedAt) return t;
    const startMs = new Date(t.timerStartedAt).getTime();
    const endMs = new Date(nowIso).getTime();
    const deltaSecs = !Number.isNaN(startMs) && endMs > startMs ? Math.floor((endMs - startMs) / 1000) : 0;
    const prevAccum = t.accumulatedActiveSeconds || 0;
    const nextSessions = [
      ...(t.timerSessions || []),
      ...(deltaSecs > 0 ? [{ startedAt: t.timerStartedAt, stoppedAt: nowIso, seconds: deltaSecs }] : [])
    ];
    return {
      ...t,
      accumulatedActiveSeconds: prevAccum + deltaSecs,
      timerStartedAt: undefined,
      timerSessions: nextSessions,
      lastUpdated: nowIso
    };
  };

  const startTaskTimer = (taskId: string) => {
    const nowIso = new Date().toISOString();
    setTasks(prev =>
      prev.map(t => {
        if (t.id !== taskId || t.isPastSnapshot) return t;
        if (t.timerStartedAt) return t; // already running
        return {
          ...t,
          startedAt: t.startedAt || nowIso,
          timerStartedAt: nowIso,
          lastUpdated: nowIso
        };
      })
    );
  };

  const pauseTaskTimer = (taskId: string) => {
    const nowIso = new Date().toISOString();
    setTasks(prev =>
      prev.map(t => (t.id === taskId && !t.isPastSnapshot ? stopAndAccumulateTaskTimer(t, nowIso) : t))
    );
  };

  const resetTaskTimer = (taskId: string) => {
    const nowIso = new Date().toISOString();
    setTasks(prev =>
      prev.map(t =>
        t.id === taskId && !t.isPastSnapshot
          ? {
              ...t,
              timerStartedAt: undefined,
              accumulatedActiveSeconds: 0,
              timerSessions: [],
              lastUpdated: nowIso
            }
          : t
      )
    );
  };

  // Automatic Completion Time Logging (FR-3.3, FR-1.2, 4.2.1)
  const completeTask = (id: string, actualMinutes?: number, targetDateStr?: string) => {
    const task = tasks.find(t => t.id === id && !t.isPastSnapshot);
    if (!task) return;

    const now = new Date();
    const nowIso = now.toISOString();
    const stoppedTask = stopAndAccumulateTaskTimer(task, nowIso);
    const trackedMinutes = stoppedTask.accumulatedActiveSeconds
      ? Math.max(1, Math.round(stoppedTask.accumulatedActiveSeconds / 60))
      : 0;
    const loggedDuration =
      actualMinutes !== undefined
        ? actualMinutes
        : trackedMinutes > 0
        ? trackedMinutes
        : task.estimatedDuration || task.reminder?.durationMinutes || 0;
    const dateStr = targetDateStr || formatDate(now);
    const timePart = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const completedTimestamp = `${dateStr} ${timePart}`;
    const repeating = isTaskRepeating(task);

    // Update Task (per-date completion for repeating tasks; global status for one-off tasks)
    setTasks(prev =>
      prev.map(t => {
        if (t.id !== id) return t;
        const base = stopAndAccumulateTaskTimer(t, nowIso);
        if (repeating) {
          const completedDates = Array.from(new Set([...(base.completedDates || []), dateStr]));
          const completionLogs = [
            ...(base.completionLogs || []).filter(log => log.date !== dateStr),
            {
              date: dateStr,
              loggedMinutes: loggedDuration,
              completedAt: completedTimestamp,
              pushedToActiveAt: base.pushedToActiveAt,
              startedAt: base.startedAt
            }
          ];
          return {
            ...base,
            status: base.status === 'in_progress' ? ('pending' as TaskStatus) : base.status,
            accumulatedActiveSeconds: 0,
            timerStartedAt: undefined,
            completedDates,
            completionLogs,
            lastUpdated: nowIso
          };
        }
        return {
          ...base,
          status: 'completed',
          loggedTimeMinutes: loggedDuration,
          completedAt: completedTimestamp,
          lastUpdated: nowIso
        };
      })
    );

    rollUpGoalCompletion(task.goalId, loggedDuration);
  };

  const skipTask = (id: string, targetDateStr?: string) => {
    const now = new Date();
    const dateStr = targetDateStr || formatDate(now);
    const skippedTimestamp = `${dateStr} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    setTasks(prev =>
      prev.map(t => {
        if (t.id !== id) return t;
        if (isTaskRepeating(t)) {
          const skippedDates = Array.from(new Set([...(t.skippedDates || []), dateStr]));
          return {
            ...t,
            status: t.status === 'in_progress' ? ('pending' as TaskStatus) : t.status,
            skippedDates,
            lastUpdated: new Date().toISOString()
          };
        }
        return {
          ...t,
          status: 'skipped',
          skippedAt: skippedTimestamp,
          lastUpdated: new Date().toISOString()
        };
      })
    );
  };

  const reorderTasks = (reorderedTasks: Task[]) => {
    setTasks(reorderedTasks);
  };

  const moveTaskUp = (taskId: string) => {
    setTasks(prev => {
      // Get all active (in_progress & pending) live tasks in order
      const curTask = prev.find(t => !t.isPastSnapshot && t.status === 'in_progress');
      const pendingList = prev
        .filter(t => !t.isPastSnapshot && t.status === 'pending')
        .sort((a, b) => a.order - b.order);
      const activeQueue = curTask ? [curTask, ...pendingList] : pendingList;

      const idx = activeQueue.findIndex(t => t.id === taskId);
      if (idx <= 0) return prev; // already at top

      const newQueue = [...activeQueue];
      const target = newQueue[idx];
      newQueue[idx] = newQueue[idx - 1];
      newQueue[idx - 1] = target;

      // New index 0 becomes in_progress; others become pending
      const updatedActive = newQueue.map((t, i) => ({
        ...t,
        order: i,
        status: (i === 0 ? 'in_progress' : 'pending') as TaskStatus,
        lastUpdated: new Date().toISOString()
      }));

      const otherTasks = prev.filter(
        t => t.isPastSnapshot || (t.status !== 'in_progress' && t.status !== 'pending')
      );
      return [...otherTasks, ...updatedActive];
    });
  };

  const sortQueueByTime = () => {
    setTasks(prev => {
      const curTask = prev.find(t => !t.isPastSnapshot && t.status === 'in_progress');
      const pendingList = prev.filter(t => !t.isPastSnapshot && t.status === 'pending');
      const otherTasks = prev.filter(
        t => t.isPastSnapshot || (t.status !== 'in_progress' && t.status !== 'pending')
      );

      const allActive = curTask ? [curTask, ...pendingList] : pendingList;
      if (allActive.length <= 1) return prev;

      // Sort all active tasks chronologically by scheduled time (sdt)
      const sortedActive = [...allActive].sort((a, b) => {
        const timeA = parseTimeToMinutes(a.sdt || '10:00');
        const timeB = parseTimeToMinutes(b.sdt || '10:00');
        return timeA - timeB;
      });

      const updated = sortedActive.map((t, idx) => ({
        ...t,
        order: idx,
        status: (idx === 0 ? 'in_progress' : 'pending') as TaskStatus,
        lastUpdated: new Date().toISOString()
      }));

      return [...otherTasks, ...updated];
    });
  };

  const moveTaskDown = (taskId: string) => {
    setTasks(prev => {
      const curTask = prev.find(t => !t.isPastSnapshot && t.status === 'in_progress');
      const pendingList = prev
        .filter(t => !t.isPastSnapshot && t.status === 'pending')
        .sort((a, b) => a.order - b.order);
      const activeQueue = curTask ? [curTask, ...pendingList] : pendingList;

      const idx = activeQueue.findIndex(t => t.id === taskId);
      if (idx < 0 || idx >= activeQueue.length - 1) return prev; // already at bottom

      const newQueue = [...activeQueue];
      const target = newQueue[idx];
      newQueue[idx] = newQueue[idx + 1];
      newQueue[idx + 1] = target;

      const updatedActive = newQueue.map((t, i) => ({
        ...t,
        order: i,
        status: (i === 0 ? 'in_progress' : 'pending') as TaskStatus,
        lastUpdated: new Date().toISOString()
      }));

      const otherTasks = prev.filter(
        t => t.isPastSnapshot || (t.status !== 'in_progress' && t.status !== 'pending')
      );
      return [...otherTasks, ...updatedActive];
    });
  };

  const pushInventoryTaskToQueue = (taskId: string) => {
    const todayStr = getTodayDateStr();
    const target = tasks.find(t => !t.isPastSnapshot && t.id === taskId && t.status === 'inventory');
    if (!target) return;

    const sdt = target.sdt?.trim() || `${todayStr} 10:00`;
    const edt = target.edt?.trim() || computeEndDateTime(sdt, target.estimatedDuration);
    const maxOrder = tasks
      .filter(t => !t.isPastSnapshot && (t.status === 'pending' || t.status === 'in_progress'))
      .reduce((max, t) => Math.max(max, t.order), 0);

    const nowIso = new Date().toISOString();
    setTasks(prev =>
      prev.map(t =>
        t.id === taskId
          ? {
              ...t,
              status: 'pending' as TaskStatus,
              order: maxOrder + 1,
              sdt,
              edt,
              pushedToActiveAt: nowIso,
              lastUpdated: nowIso
            }
          : t
      )
    );
  };

  const promoteTaskToFocus = (taskId: string) => {
    const target = tasks.find(t => !t.isPastSnapshot && t.id === taskId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const targetGoal = target.goalId ? goals.find(g => g.id === target.goalId) : undefined;
    const targetIsShadow = Boolean(target.isShadow || targetGoal?.isShadow);
    const activeId = currentTask?.id;
    const activeGoal = currentTask?.goalId ? goals.find(g => g.id === currentTask.goalId) : undefined;
    const activeIsShadow = Boolean(currentTask?.isShadow || activeGoal?.isShadow);

    setTasks(prev =>
      prev.map(t => {
        if (t.isPastSnapshot) return t;
        if (t.id === taskId) {
          return {
            ...t,
            status: 'in_progress' as TaskStatus,
            pushedToActiveAt: t.pushedToActiveAt || nowIso,
            lastUpdated: nowIso
          };
        }
        // If the currently displayed focus task was still 'pending' and either task is Shadow,
        // lock it into 'in_progress' so multiple Shadow tasks (or Shadow + Regular) run simultaneously.
        if (activeId && t.id === activeId && (targetIsShadow || activeIsShadow)) {
          return {
            ...t,
            status: 'in_progress' as TaskStatus,
            pushedToActiveAt: t.pushedToActiveAt || nowIso,
            lastUpdated: nowIso
          };
        }
        // Allow simultaneous focus when one is Shadow and the other is Regular.
        // Only demote an existing in_progress task if it's the same track (both Regular).
        if (t.status === 'in_progress') {
          const tGoal = t.goalId ? goals.find(g => g.id === t.goalId) : undefined;
          const tIsShadow = Boolean(t.isShadow || tGoal?.isShadow);
          if (!targetIsShadow && !tIsShadow) {
            const stopped = stopAndAccumulateTaskTimer(t, nowIso);
            return {
              ...stopped,
              status: 'pending' as TaskStatus,
              lastUpdated: nowIso
            };
          }
        }
        return t;
      })
    );
  };

  const returnTaskToQueue = (taskId: string) => {
    const nowIso = new Date().toISOString();
    setTasks(prev => {
      const maxOrder = prev
        .filter(t => !t.isPastSnapshot && (t.status === 'pending' || t.status === 'in_progress'))
        .reduce((m, t) => Math.max(m, t.order || 0), 0);
      return prev.map(t => {
        if (t.id !== taskId || t.isPastSnapshot) return t;
        const stopped = stopAndAccumulateTaskTimer(t, nowIso);
        return {
          ...stopped,
          status: 'pending' as TaskStatus,
          order: maxOrder + 1,
          lastUpdated: nowIso
        };
      });
    });
  };

  const returnTaskToInventory = (taskId: string) => {
    const nowIso = new Date().toISOString();
    setTasks(prev =>
      prev.map(t => {
        if (t.id !== taskId || t.isPastSnapshot) return t;
        const stopped = stopAndAccumulateTaskTimer(t, nowIso);
        return {
          ...stopped,
          status: 'inventory' as TaskStatus,
          lastUpdated: nowIso
        };
      })
    );
  };

  // Goal Actions
  const addGoal = (goalData: Omit<Goal, 'id' | 'completionPercentage'>): Goal => {
    const id = 'goal-' + Date.now();
    let initialPct = 0;
    if (goalData.metricType === 'unit_ratio' && goalData.targetUnits) {
      initialPct = Math.round(((goalData.currentUnits || 0) / goalData.targetUnits) * 100);
    } else if (goalData.metricType === 'dual_effort_tasks') {
      const taskP = goalData.targetTasks ? ((goalData.completedTasksCount || 0) / goalData.targetTasks) * 50 : 0;
      const hourP = goalData.targetHours ? ((goalData.loggedHours || 0) / goalData.targetHours) * 50 : 0;
      initialPct = Math.round(taskP + hourP);
    } else if (goalData.metricType === 'cadence_percentage' && goalData.cadencePerWeek) {
      initialPct = Math.round(((goalData.currentWeeklyCount || 0) / goalData.cadencePerWeek) * 100);
    }

    const newGoal: Goal = {
      ...goalData,
      id,
      completionPercentage: Math.min(100, initialPct)
    };
    setGoals(prev => [...prev, newGoal]);

    // Auto-break target effort hours across target tasks into Task Inventory (unscheduled until pushed to queue)
    if (
      goalData.targetHours &&
      goalData.targetHours > 0 &&
      goalData.targetTasks &&
      goalData.targetTasks > 0
    ) {
      const durations = splitEffortIntoTaskDurations(goalData.targetHours, goalData.targetTasks);
      const shortGoalName = newGoal.name.split('—')[0].trim();
      const baseTs = Date.now();
      setTasks(prev => {
        const baseOrder = prev.length;
        const generatedTasks: Task[] = durations.map((dur, idx) => ({
          id: `task-inv-${baseTs}-${idx + 1}`,
          itemType: newGoal.type === 'routine' ? 'routine' : 'regular',
          title: `${shortGoalName} — Task ${idx + 1}/${durations.length}`,
          description: `Auto-generated task ${idx + 1} of ${durations.length} (${dur}m) for goal "${newGoal.name}".`,
          goalId: id,
          estimatedDuration: dur,
          taskQuantity: 1,
          repeat: 'none',
          reminder: { enabled: false, frequency: 'once', date: '', time: '', durationMinutes: 0 },
          pushToCalendar: false,
          dayTypeTag: 'both',
          status: 'inventory',
          loggedTimeMinutes: 0,
          order: baseOrder + idx + 1,
          lastUpdated: new Date().toISOString()
        }));
        return [...prev, ...generatedTasks];
      });
    }

    return newGoal;
  };

  const updateGoal = (id: string, updates: Partial<Goal>) => {
    setGoals(prev =>
      prev.map(g => {
        if (g.id !== id) return g;
        const updated = { ...g, ...updates };

        // Recalculate %
        if (updated.metricType === 'unit_ratio' && updated.targetUnits) {
          updated.completionPercentage = Math.min(
            100,
            Math.round(((updated.currentUnits || 0) / updated.targetUnits) * 100)
          );
        } else if (updated.metricType === 'dual_effort_tasks') {
          const tP = updated.targetTasks ? ((updated.completedTasksCount || 0) / updated.targetTasks) * 50 : 0;
          const hP = updated.targetHours ? ((updated.loggedHours || 0) / updated.targetHours) * 50 : 0;
          updated.completionPercentage = Math.min(100, Math.round(tP + hP));
        } else if (updated.metricType === 'cadence_percentage' && updated.cadencePerWeek) {
          updated.completionPercentage = Math.min(
            100,
            Math.round(((updated.currentWeeklyCount || 0) / updated.cadencePerWeek) * 100)
          );
        }

        return updated;
      })
    );
  };

  // Safe Deletion: Prevents orphaned task records (FR Data Integrity rule)
  const deleteGoal = (id: string, taskAction: 'reassign' | 'archive', newGoalId?: string) => {
    setTasks(prev =>
      prev.map(t => {
        if (t.goalId === id) {
          if (taskAction === 'reassign' && newGoalId) {
            return { ...t, goalId: newGoalId };
          } else {
            return { ...t, status: 'archived', goalId: undefined };
          }
        }
        return t;
      })
    );
    setGoals(prev => prev.filter(g => g.id !== id));
  };

  // Routine Actions
  const addRoutine = (routineData: Omit<Routine, 'id' | 'dailyCountTracking'>): Routine => {
    const id = 'routine-' + Date.now();
    const startDate = routineData.startDate?.trim() || getTodayDateStr();
    const newRoutine: Routine = {
      ...routineData,
      id,
      startDate,
      effectiveFrom: routineData.effectiveFrom || startDate,
      dailyCountTracking: 0
    };
    setRoutines(prev => [...prev, newRoutine]);
    return newRoutine;
  };

  const updateRoutine = (id: string, updates: Partial<Routine>) => {
    setRoutines(prev =>
      applyForwardOnlyUpdate(
        prev,
        id,
        () => true,
        r => ({ ...r, ...updates })
      )
    );
  };

  const deleteRoutine = (id: string) => {
    setRoutines(prev => prev.filter(r => r.id !== id));
  };

  const incrementRoutineCount = (id: string) => {
    setRoutines(prev =>
      prev.map(r => (r.id === id ? { ...r, dailyCountTracking: r.dailyCountTracking + 1 } : r))
    );
  };

  const completeRoutine = (id: string, targetDateStr?: string) => {
    const routine = routines.find(r => r.id === id && !r.isPastSnapshot);
    if (!routine) return;

    const now = new Date();
    const dateStr = targetDateStr || formatDate(now);
    const timePart = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const completedTimestamp = `${dateStr} ${timePart}`;

    const alreadyCompletedToday = Boolean(routine.completedDates?.includes(dateStr));
    if (alreadyCompletedToday) return;

    setRoutines(prev =>
      prev.map(r => {
        if (r.id !== id) return r;
        const completedDates = Array.from(new Set([...(r.completedDates || []), dateStr]));
        const completionLogs = [
          ...(r.completionLogs || []).filter(log => log.date !== dateStr),
          { date: dateStr, loggedMinutes: r.defaultDuration, completedAt: completedTimestamp }
        ];
        return {
          ...r,
          dailyCountTracking: r.dailyCountTracking + 1,
          completedDates,
          completionLogs
        };
      })
    );

    rollUpGoalCompletion(routine.goalId, routine.defaultDuration);
  };

  // Day Event Actions
  const addDayEvent = (eventData: Omit<DayEvent, 'id'>): DayEvent => {
    const id = 'event-' + Date.now();
    const newEvent: DayEvent = { ...eventData, id };
    setDayEvents(prev => [...prev, newEvent]);
    return newEvent;
  };

  const updateDayEvent = (id: string, updates: Partial<DayEvent>) => {
    const todayStr = getTodayDateStr();
    setDayEvents(prev =>
      applyForwardOnlyUpdate(
        prev,
        id,
        e => e.date < todayStr || Boolean(e.repeat && e.repeat !== 'none'),
        (e, minDateStr) => {
          const merged = { ...e, ...updates };
          if ((!merged.repeat || merged.repeat === 'none') && merged.date < minDateStr) {
            merged.date = minDateStr;
          }
          return merged;
        }
      )
    );
  };

  const deleteDayEvent = (id: string) => {
    setDayEvents(prev => prev.filter(e => e.id !== id));
  };

  // Calendar Day-Type Labeling (FR-6)
  const setDayClassification = (dates: string[], type: DayType) => {
    setDayClassifications(prev => {
      const next = { ...prev };
      dates.forEach(d => {
        next[d] = type;
      });
      return next;
    });
  };

  // Inbound 2-Way Sync Simulator (FR-7.3)
  const simulateExternalEventChange = (
    eventId: string,
    newStart: string,
    newEnd: string,
    newTitle?: string
  ) => {
    const ext = externalEvents.find(e => e.id === eventId);
    if (!ext) return;

    // Update external calendar event
    const updatedExt: ExternalCalendarEvent = {
      ...ext,
      start: newStart,
      end: newEnd,
      title: newTitle || ext.title,
      updatedAt: new Date().toISOString()
    };

    setExternalEvents(prev => prev.map(e => (e.id === eventId ? updatedExt : e)));

    // Inbound sync to linked task in planner (last-write-wins)
    if (ext.syncedWithTaskId) {
      setTasks(prev =>
        prev.map(t => {
          if (t.id === ext.syncedWithTaskId) {
            const startClean = newStart.replace('T', ' ').substring(0, 16);
            const endClean = newEnd.replace('T', ' ').substring(0, 16);

            // Compute new duration in minutes if both valid
            const sDate = new Date(newStart);
            const eDate = new Date(newEnd);
            const diffMins = Math.max(0, Math.round((eDate.getTime() - sDate.getTime()) / 60000));

            return {
              ...t,
              title: newTitle || t.title,
              sdt: startClean,
              edt: endClean,
              estimatedDuration: diffMins > 0 ? diffMins : t.estimatedDuration,
              lastUpdated: new Date().toISOString()
            };
          }
          return t;
        })
      );

      addSyncLog({
        direction: 'inbound',
        entityType: 'calendar_event',
        title: updatedExt.title,
        action: 'update',
        status: 'synced',
        details: `Inbound sync from Google Calendar: Event "${updatedExt.title}" rescheduled to ${newStart.substring(
          0,
          16
        )}. Planner task updated.`
      });
    }
  };

  const simulateExternalEventDelete = (eventId: string) => {
    const ext = externalEvents.find(e => e.id === eventId);
    if (!ext) return;

    setExternalEvents(prev => prev.filter(e => e.id !== eventId));

    if (ext.syncedWithTaskId) {
      // Inbound delete: mark task as skipped/archived or pushToCalendar false
      setTasks(prev =>
        prev.map(t =>
          t.id === ext.syncedWithTaskId ? { ...t, pushToCalendar: false, externalEventId: undefined } : t
        )
      );
      addSyncLog({
        direction: 'inbound',
        entityType: 'calendar_event',
        title: ext.title,
        action: 'delete',
        status: 'synced',
        details: `External event "${ext.title}" was deleted. Detached calendar sync flag on planner task.`
      });
    }
  };

  const simulateExternalEventCreate = (title: string, start: string, end: string) => {
    const extId = 'ext-sim-' + Date.now();
    const newExt: ExternalCalendarEvent = {
      id: extId,
      title,
      start,
      end,
      source: 'google_calendar',
      updatedAt: new Date().toISOString()
    };
    setExternalEvents(prev => [...prev, newExt]);

    // Also import into Day Events
    const datePart = start.split('T')[0];
    const timePart = start.split('T')[1]?.substring(0, 5) || '10:00';
    const sDate = new Date(start);
    const eDate = new Date(end);
    const durationMins = Math.max(15, Math.round((eDate.getTime() - sDate.getTime()) / 60000));

    addDayEvent({
      title,
      date: datePart,
      time: timePart,
      duration: durationMins,
      dayTypeLabel: 'workday',
      twoWaySyncToken: extId,
      isExternal: true
    });

    addSyncLog({
      direction: 'inbound',
      entityType: 'calendar_event',
      title,
      action: 'create',
      status: 'synced',
      details: `Inbound sync: Received external Google Calendar event "${title}" on ${datePart} at ${timePart}. Imported into Day Events.`
    });
  };

  // End-of-Day Rollover Engine (FR-1.2, 4.1)
  const executeRollover = (): RolloverResult => {
    const rolledTasks: { id: string; title: string; fromDate: string; toDate: string }[] = [];
    const closedMilestones: { id: string; title: string }[] = [];
    const anchoredReminders: { id: string; title: string }[] = [];

    const activeTasks = tasks.filter(t => t.status === 'pending' || t.status === 'in_progress');

    setTasks(prev =>
      prev.map(task => {
        if (task.isPastSnapshot || (task.status !== 'pending' && task.status !== 'in_progress')) {
          return task;
        }

        // Rule 1: Standalone Reminder or Repeating Task: Rolls over? NO.
        // Repeating tasks stay anchored on their recurring schedule rather than shifting start dates.
        if (task.itemType === 'reminder' || isTaskRepeating(task)) {
          anchoredReminders.push({ id: task.id, title: task.title });
          return task;
        }

        // Rule 2: Regular / Routine Task with duration === 0: Rolls over? NO.
        // Treated as zero-duration checkpoint/milestone; closes at day's end without rolling forward.
        if (task.estimatedDuration === 0) {
          closedMilestones.push({ id: task.id, title: task.title });
          return {
            ...task,
            status: 'completed',
            completedAt: `${formatDate(new Date())} 23:59 (Closed Milestone)`
          };
        }

        // Rule 3: Regular / Routine Task with duration > 0: Rolls over? YES.
        // Automatically rolls forward to next calendar date matching its For day-type tag (Workday, Holiday, or Both).
        // Updates SDT / EDT and syncs via two-way calendar sync if enabled.
        const taskSdt = task.sdt || `${currentDate} 09:00`;
        const taskEdt = task.edt || `${currentDate} 10:00`;
        const currentTaskDate = taskSdt.split(' ')[0] || taskSdt.split('T')[0] || formatDate(new Date());
        const nextEligibleDate = findNextMatchingDate(
          currentTaskDate,
          task.dayTypeTag,
          dayClassifications
        );

        const timePartStart = taskSdt.includes(' ')
          ? taskSdt.split(' ')[1]
          : taskSdt.includes('T')
          ? taskSdt.split('T')[1]
          : '09:00';
        const timePartEnd = taskEdt.includes(' ')
          ? taskEdt.split(' ')[1]
          : taskEdt.includes('T')
          ? taskEdt.split('T')[1]
          : '10:00';

        const newSdt = `${nextEligibleDate} ${timePartStart}`;
        const newEdt = `${nextEligibleDate} ${timePartEnd}`;

        rolledTasks.push({
          id: task.id,
          title: task.title,
          fromDate: currentTaskDate,
          toDate: nextEligibleDate
        });

        // If pushToCalendar is true, sync the rolled-over dates to external calendar
        if (task.pushToCalendar && syncEnabled && task.externalEventId) {
          setExternalEvents(extPrev =>
            extPrev.map(e =>
              e.id === task.externalEventId
                ? {
                    ...e,
                    start: `${nextEligibleDate}T${timePartStart}`,
                    end: `${nextEligibleDate}T${timePartEnd}`,
                    updatedAt: new Date().toISOString()
                  }
                : e
            )
          );
        }

        return {
          ...task,
          sdt: newSdt,
          edt: newEdt,
          lastUpdated: new Date().toISOString()
        };
      })
    );

    const result: RolloverResult = {
      rolledTasks,
      closedMilestones,
      anchoredReminders
    };

    setLastRolloverResult(result);

    addSyncLog({
      direction: 'outbound',
      entityType: 'task',
      title: 'End-of-Day Rollover (00:00)',
      action: 'rollover',
      status: 'synced',
      details: `Rolled over ${rolledTasks.length} task(s), closed ${closedMilestones.length} milestone(s), anchored ${anchoredReminders.length} reminder(s).`
    });

    return result;
  };

  const clearRolloverResult = () => setLastRolloverResult(null);

  const buildBackupPayload = useCallback(
    (createdAt: string = new Date().toISOString()): PlannerBackupPayload => ({
      version: 1,
      app: 'goal-driven-task-manager',
      createdAt,
      goals,
      tasks,
      routines,
      dayEvents,
      dayClassifications,
      externalEvents,
      notes,
      gapLogs
    }),
    [goals, tasks, routines, dayEvents, dayClassifications, externalEvents, notes, gapLogs]
  );

  const restoreBackupPayload = useCallback(
    (
      input: unknown,
      options?: { autoSavePreRestore?: boolean }
    ): PlannerBackupPayload => {
      const parsed = parseBackupPayload(input);
      if (options?.autoSavePreRestore !== false) {
        try {
          saveLocalSnapshot('Auto-backup before restore', buildBackupPayload());
        } catch {
          // Do not block restore if localStorage snapshot storage is full
        }
      }

      setGoals(parsed.goals);
      setTasks(parsed.tasks);
      setRoutines(parsed.routines);
      setDayEvents(parsed.dayEvents);
      setDayClassifications(parsed.dayClassifications);
      if (parsed.externalEvents) {
        setExternalEvents(parsed.externalEvents);
      }
      if (parsed.notes) {
        setNotes(parsed.notes);
      }
      if (parsed.gapLogs) {
        setGapLogs(parsed.gapLogs);
      }
      return parsed;
    },
    [buildBackupPayload]
  );

  const resetToSampleData = () => {
    localStorage.clear();
    setGoals(INITIAL_GOALS);
    setTasks(INITIAL_TASKS);
    setRoutines(INITIAL_ROUTINES);
    setDayEvents(INITIAL_DAY_EVENTS);
    setDayClassifications(INITIAL_DAY_CLASSIFICATIONS);
    setExternalEvents(INITIAL_EXTERNAL_EVENTS);
    setSyncLogs([]);
    setNotes([]);
    setGapLogs([]);
    setOpenGapStartTime(null);
    setLastRolloverResult(null);
  };

  // Computed layout lists for Execution Dashboard (FR-1)
  const todayStr = getTodayDateStr();
  const liveTasks = tasks.filter(t => !t.isPastSnapshot);
  const completedTasks: Task[] = liveTasks
    .filter(t => {
      if (isTaskRepeating(t)) {
        return Boolean(t.completedDates?.includes(todayStr));
      }
      return t.status === 'completed';
    })
    .map(t => {
      if (isTaskRepeating(t)) {
        const todayLog = t.completionLogs?.find(log => log.date === todayStr);
        return {
          ...t,
          loggedTimeMinutes: todayLog?.loggedMinutes ?? (t.estimatedDuration || t.reminder?.durationMinutes || 0),
          completedAt: todayLog?.completedAt ?? `${todayStr} 12:00`
        };
      }
      return t;
    });

  const liveRoutines = routines.filter(r => !r.isPastSnapshot);
  const completedRoutinesToday = liveRoutines.filter(r => Boolean(r.completedDates?.includes(todayStr)));
  const inventoryTasks = liveTasks
    .filter(t => t.status === 'inventory')
    .sort((a, b) => a.order - b.order);

  // Completed or skipped task immediately preceding current task
  const previousTask =
    liveTasks
      .filter(t => (t.status === 'completed' || t.status === 'skipped') && t.order < 0)
      .sort((a, b) => b.order - a.order)[0] ||
    completedTasks.slice(-1)[0] ||
    null;

  // Current active focus task: first in_progress task, or first pending task (excluding repeating tasks already done/skipped today)
  const activeFocusCandidates = liveTasks.filter(
    t =>
      t.status === 'in_progress' &&
      !isTaskCompletedOnDate(t, todayStr) &&
      !isTaskSkippedOnDate(t, todayStr)
  );
  const pendingCandidates = liveTasks
    .filter(
      t =>
        t.status === 'pending' &&
        !isTaskCompletedOnDate(t, todayStr) &&
        !isTaskSkippedOnDate(t, todayStr)
    )
    .sort((a, b) => a.order - b.order);

  const currentTask =
    activeFocusCandidates[0] ||
    pendingCandidates[0] ||
    null;

  const concurrentFocusTasks = activeFocusCandidates.filter(t => t.id !== currentTask?.id);

  // Up Next task: first pending task after current task
  const remainingPending = pendingCandidates.filter(t => t.id !== currentTask?.id);
  const upNextTask = remainingPending[0] || null;

  // Next in Queue: pipeline of upcoming tasks after Up Next
  const nextInQueue = remainingPending.slice(1);

  // Active date & classification
  const currentDate = '2026-11-27'; // Fixed anchor for demo matching BRD date
  const currentDayType = dayClassifications[currentDate] || 'workday';

  // Automatic Gap Audit Logging (startTime is strictly captured when Play is pressed)
  useEffect(() => {
    if (currentTask) {
      if (openGapStartTime) {
        const startMs = new Date(openGapStartTime).getTime();
        const endIso = new Date().toISOString();
        const endMs = new Date(endIso).getTime();
        const durationMinutes = Math.round((endMs - startMs) / 60000);
        if (!Number.isNaN(startMs) && durationMinutes >= 1) {
          const entry: GapLogEntry = {
            id: 'gap-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
            date: formatDate(new Date(startMs)),
            startTime: openGapStartTime,
            endTime: endIso,
            durationMinutes,
            reason: 'no_active_task',
            note: `No active task pushed before "${currentTask.title}"`
          };
          setGapLogs(prev => [entry, ...prev]);
        }
        setOpenGapStartTime(null);
      }
    } else if (!openGapStartTime) {
      setOpenGapStartTime(new Date().toISOString());
    }
  }, [currentTask, openGapStartTime]);

  // Auto-Push Engine: automatically push scheduled tasks/reminders with autoPush=true to active window
  useEffect(() => {
    const runAutoPush = () => {
      const now = new Date();
      const todayDate = formatDate(now);
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const todayType = resolveDayType(todayDate, dayClassifications);

      setTasks(prev => {
        let changed = false;
        const nowIso = now.toISOString();
        const next = prev.map(t => {
          if (t.isPastSnapshot) return t;
          if (t.status !== 'pending' && t.status !== 'inventory') return t;
          if (isTaskCompletedOnDate(t, todayDate) || isTaskSkippedOnDate(t, todayDate)) return t;

          const linkedGoal = t.goalId ? goals.find(g => g.id === t.goalId) : undefined;
          const hasAutoPush = Boolean(
            t.autoPush || (t.reminder?.enabled && t.reminder.autoPush) || linkedGoal?.autoPush
          );
          if (!hasAutoPush) return t;
          if (!isTaskScheduledOnDate(t, todayDate, todayType)) return t;

          const remMatch = isReminderForDate(t.reminder, todayDate, todayType);
          const timeStr = (remMatch && t.reminder?.time) || extractTimePart(t.sdt);
          const scheduledMins = timeStr ? parseTimeToMinutes(timeStr) : 0;
          if (scheduledMins < 9999 && scheduledMins > nowMins) return t;

          changed = true;
          return {
            ...t,
            status: 'in_progress' as TaskStatus,
            pushedToActiveAt: t.pushedToActiveAt || nowIso,
            startedAt: t.startedAt || nowIso,
            lastUpdated: nowIso
          };
        });
        return changed ? next : prev;
      });
    };

    runAutoPush();
    const timer = window.setInterval(runAutoPush, 30000);
    return () => window.clearInterval(timer);
  }, [goals, dayClassifications]);

  return (
    <PlannerContext.Provider
      value={{
        activeTab,
        setActiveTab,
        viewDropdownSelection,
        setViewDropdownSelection,
        goals,
        tasks,
        routines,
        dayEvents,
        dayClassifications,
        syncEnabled,
        setSyncEnabled,
        externalEvents,
        syncLogs,
        notes,
        gapLogs,
        openGapStartTime,
        addNote,
        deleteNote,
        clearGapLogs,
        addTask,
        updateTask,
        deleteTask,
        completeTask,
        skipTask,
        reorderTasks,
        moveTaskUp,
        moveTaskDown,
        sortQueueByTime,
        pushInventoryTaskToQueue,
        promoteTaskToFocus,
        returnTaskToQueue,
        returnTaskToInventory,
        startTaskTimer,
        pauseTaskTimer,
        resetTaskTimer,
        addGoal,
        updateGoal,
        deleteGoal,
        addRoutine,
        updateRoutine,
        deleteRoutine,
        incrementRoutineCount,
        completeRoutine,
        addDayEvent,
        updateDayEvent,
        deleteDayEvent,
        setDayClassification,
        executeRollover,
        lastRolloverResult,
        clearRolloverResult,
        simulateExternalEventChange,
        simulateExternalEventDelete,
        simulateExternalEventCreate,
        completedTasks,
        completedRoutinesToday,
        inventoryTasks,
        previousTask,
        currentTask,
        concurrentFocusTasks,
        upNextTask,
        nextInQueue,
        currentDate,
        currentDayType,
        gistConfig,
        setGistConfig,
        gistSyncStatus,
        gistSyncError,
        syncPullFromGist,
        syncPushToGist,
        createAndBindSecretGist,
        barkConfig,
        setBarkConfig,
        sendBarkNotification,
        buildBackupPayload,
        restoreBackupPayload,
        resetToSampleData
      }}
    >
      {children}
    </PlannerContext.Provider>
  );
};

export const usePlanner = () => {
  const context = useContext(PlannerContext);
  if (!context) {
    throw new Error('usePlanner must be used within a PlannerProvider');
  }
  return context;
};
