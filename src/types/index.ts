export type DayType = 'workday' | 'holiday' | 'partial';

export type DayTypeFilter = 'workday' | 'holiday' | 'both';

export type GoalType = 'regular' | 'routine';

export type GoalMetricType = 'unit_ratio' | 'dual_effort_tasks' | 'cadence_percentage';

export interface Goal {
  id: string;
  name: string;
  type: GoalType;
  metricType: GoalMetricType;
  targetUnits?: number;
  currentUnits?: number;
  unitLabel?: string;
  targetHours?: number;
  loggedHours?: number;
  targetTasks?: number;
  completedTasksCount?: number;
  cadencePerWeek?: number;
  currentWeeklyCount?: number;
  completionPercentage: number;
  color?: string;
  isArchived?: boolean;
  isShadow?: boolean;
  autoPush?: boolean;
  countInventoryInBudget?: boolean;
  inventoryBudgetMonth?: string; // Legacy single YYYY-MM
  inventoryBudgetFromMonth?: string; // YYYY-MM (inclusive)
  inventoryBudgetToMonth?: string; // YYYY-MM (inclusive)
}

export type TaskItemType = 'regular' | 'routine' | 'reminder';

export type TaskStatus = 'inventory' | 'pending' | 'in_progress' | 'completed' | 'skipped' | 'archived';

export interface ReminderConfig {
  enabled: boolean;
  frequency: 'once' | 'daily' | 'weekday' | 'holiday' | 'weekly' | 'monthly' | 'yearly';
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMinutes: number;
  isShadow?: boolean;
  isUrgent?: boolean;
  autoPush?: boolean;
}

export interface EffectiveRange {
  effectiveFrom?: string; // YYYY-MM-DD (inclusive)
  effectiveUntil?: string; // YYYY-MM-DD (inclusive)
  isPastSnapshot?: boolean;
}

export type TaskRecurrence = 'none' | 'daily' | 'weekday' | 'holiday' | 'weekly' | 'monthly' | 'yearly';

export interface TaskTimeLeg {
  start: string; // ISO timestamp
  end?: string; // ISO timestamp
  minutes: number;
}

export interface TaskCompletionLog {
  date: string; // YYYY-MM-DD
  loggedMinutes: number;
  completedAt: string;
  pushedToActiveAt?: string;
  startedAt?: string;
  endedAt?: string;
  timeLegs?: TaskTimeLeg[];
}

export interface TaskTimerSession {
  startedAt: string; // ISO
  stoppedAt: string; // ISO
  seconds: number;
}

export interface Task extends EffectiveRange {
  id: string;
  itemType: TaskItemType;
  title: string;
  description: string;
  goalId?: string;
  routineId?: string;
  estimatedDuration: number; // in minutes. 0 disables rollover
  sdt?: string; // Start Date Time: YYYY-MM-DD HH:mm (optional, defaults to scheduled date)
  edt?: string; // End Date Time: YYYY-MM-DD HH:mm (optional)
  taskQuantity: number;
  repeat?: TaskRecurrence;
  rolloverFrequency?: 'daily' | 'weekly' | 'monthly';
  reminder: ReminderConfig;
  pushToCalendar: boolean;
  isShadow?: boolean;
  autoPush?: boolean;
  isEmptyTimeTask?: boolean;
  manualOrderPinned?: boolean;
  dayTypeTag: DayTypeFilter;
  status: TaskStatus;
  loggedTimeMinutes: number;
  order: number;
  pushedToActiveAt?: string;
  startedAt?: string;
  endedAt?: string;
  activeLegStartedAt?: string;
  timeLegs?: TaskTimeLeg[];
  timerStartedAt?: string; // ISO when Play is currently running
  accumulatedActiveSeconds?: number; // Total paused/stopped seconds
  timerSessions?: TaskTimerSession[];
  completedAt?: string;
  skippedAt?: string;
  completedDates?: string[];
  skippedDates?: string[];
  completionLogs?: TaskCompletionLog[];
  externalEventId?: string;
  sourceEventId?: string;
  sourceRoutineId?: string;
  sourceDateStr?: string;
  lastUpdated?: string;
}

export interface Routine extends EffectiveRange {
  id: string;
  name: string;
  frequency: string; // e.g. "Daily", "Weekly", "Monthly", "Yearly", "6/week"
  startDate?: string; // YYYY-MM-DD (first active date; prevents backfilling past dates)
  time?: string; // Scheduled Time (HH:mm), e.g. "07:00", "19:00"
  defaultDuration: number; // in minutes
  dayTypeTag: DayTypeFilter;
  dailyCountTracking: number;
  goalId?: string;
  isShadow?: boolean;
  completedDates?: string[];
  completionLogs?: TaskCompletionLog[];
}

export type EventRecurrence = 'none' | 'daily' | 'weekday' | 'holiday' | 'weekly' | 'monthly' | 'yearly';

export interface DayEvent extends EffectiveRange {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  duration: number; // in minutes
  dayTypeLabel: DayType;
  repeat?: EventRecurrence; // Daily, Weekly, Monthly, Yearly, None
  isShadow?: boolean;
  autoPush?: boolean;
  completedDates?: string[];
  twoWaySyncToken?: string;
  isExternal?: boolean;
}

export interface ExternalCalendarEvent {
  id: string;
  title: string;
  start: string; // ISO
  end: string; // ISO
  description?: string;
  syncedWithTaskId?: string;
  source: 'google_calendar';
  updatedAt: string;
}

export interface SyncLogEntry {
  id: string;
  timestamp: string;
  direction: 'outbound' | 'inbound';
  entityType: 'task' | 'calendar_event';
  title: string;
  action: 'create' | 'update' | 'delete' | 'rollover';
  status: 'synced' | 'conflict_resolved';
  details: string;
}

export interface Note {
  id: string;
  content: string;
  createdAt: string; // ISO timestamp
  updatedAt?: string;
  noteType: 'general' | 'task';
  taskId?: string;
  taskTitle?: string;
  goalId?: string;
  goalName?: string;
  source: 'web' | 'iphone_shortcut';
}

export interface GapLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // ISO timestamp
  endTime: string; // ISO timestamp
  durationMinutes: number;
  reason: 'no_active_task';
  note?: string;
}

export type ActiveTab = 'exec' | 'goals' | 'week' | 'month' | 'budget' | 'cal' | 'notes' | 'audit' | 'master';
