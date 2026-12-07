import {
  DayEvent,
  DayType,
  ExternalCalendarEvent,
  GapLogEntry,
  Goal,
  Note,
  Routine,
  Task
} from '../types';

export interface PlannerBackupPayload {
  version: 1;
  app: 'goal-driven-task-manager';
  createdAt: string;
  goals: Goal[];
  tasks: Task[];
  routines: Routine[];
  dayEvents: DayEvent[];
  dayClassifications: Record<string, DayType>;
  externalEvents?: ExternalCalendarEvent[];
  notes?: Note[];
  gapLogs?: GapLogEntry[];
}

export interface LocalBackupSnapshot {
  id: string;
  label: string;
  createdAt: string;
  stats: {
    goals: number;
    tasks: number;
    routines: number;
    dayEvents: number;
  };
  payload: PlannerBackupPayload;
}

const LOCAL_SNAPSHOTS_KEY = 'goal_driven_planner_state_v1_local_backups';
const MAX_LOCAL_SNAPSHOTS = 10;

export function parseBackupPayload(input: unknown): PlannerBackupPayload {
  const parsed = typeof input === 'string' ? JSON.parse(input) : input;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file is not a valid JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (
    !Array.isArray(obj.goals) ||
    !Array.isArray(obj.tasks) ||
    !Array.isArray(obj.routines)
  ) {
    throw new Error('Invalid backup format: missing goals, tasks, or routines arrays.');
  }

  return {
    version: 1,
    app: 'goal-driven-task-manager',
    createdAt:
      typeof obj.createdAt === 'string'
        ? obj.createdAt
        : typeof obj.updatedAt === 'string'
        ? obj.updatedAt
        : new Date().toISOString(),
    goals: obj.goals as Goal[],
    tasks: obj.tasks as Task[],
    routines: obj.routines as Routine[],
    dayEvents: Array.isArray(obj.dayEvents) ? (obj.dayEvents as DayEvent[]) : [],
    dayClassifications:
      obj.dayClassifications && typeof obj.dayClassifications === 'object'
        ? (obj.dayClassifications as Record<string, DayType>)
        : {},
    externalEvents: Array.isArray(obj.externalEvents)
      ? (obj.externalEvents as ExternalCalendarEvent[])
      : undefined,
    notes: Array.isArray(obj.notes) ? (obj.notes as Note[]) : undefined,
    gapLogs: Array.isArray(obj.gapLogs) ? (obj.gapLogs as GapLogEntry[]) : undefined
  };
}

export function listLocalSnapshots(): LocalBackupSnapshot[] {
  const raw = localStorage.getItem(LOCAL_SNAPSHOTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalBackupSnapshot[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalSnapshot(
  label: string,
  payload: PlannerBackupPayload
): LocalBackupSnapshot[] {
  const existing = listLocalSnapshots();
  const nextSnapshot: LocalBackupSnapshot = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: label.trim() || `Snapshot ${new Date().toLocaleString()}`,
    createdAt: payload.createdAt || new Date().toISOString(),
    stats: {
      goals: payload.goals.length,
      tasks: payload.tasks.length,
      routines: payload.routines.length,
      dayEvents: payload.dayEvents.length
    },
    payload
  };

  const nextList = [nextSnapshot, ...existing].slice(0, MAX_LOCAL_SNAPSHOTS);
  try {
    localStorage.setItem(LOCAL_SNAPSHOTS_KEY, JSON.stringify(nextList));
  } catch {
    // Fallback: keep fewer snapshots if browser localStorage quota is tight
    const trimmed = [nextSnapshot, ...existing].slice(0, 3);
    try {
      localStorage.setItem(LOCAL_SNAPSHOTS_KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      throw new Error(
        'Browser localStorage quota is full. Delete old snapshots or download a JSON file backup.'
      );
    }
  }
  return nextList;
}

export function deleteLocalSnapshot(id: string): LocalBackupSnapshot[] {
  const nextList = listLocalSnapshots().filter(item => item.id !== id);
  localStorage.setItem(LOCAL_SNAPSHOTS_KEY, JSON.stringify(nextList));
  return nextList;
}

export function formatBackupFilename(prefix: string = 'task-manager-backup'): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(
    now.getHours()
  )}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return `${prefix}-${stamp}.json`;
}
