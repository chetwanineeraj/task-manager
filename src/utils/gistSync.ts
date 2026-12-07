import { DayEvent, DayType, GapLogEntry, Goal, Note, Routine, Task } from '../types';

export const GIST_FILENAME = 'planner-data.json';

export interface GistSyncConfig {
  token: string;
  gistId: string;
  autoSync: boolean;
  lastSyncedAt?: string;
}

export interface SyncedPlannerPayload {
  version: number;
  updatedAt: string;
  goals: Goal[];
  tasks: Task[];
  routines: Routine[];
  dayEvents: DayEvent[];
  dayClassifications: Record<string, DayType>;
  notes?: Note[];
  gapLogs?: GapLogEntry[];
}

const GITHUB_API_BASE = 'https://api.github.com';

function buildHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };
}

export async function fetchGistState(
  token: string,
  gistId: string
): Promise<SyncedPlannerPayload> {
  const res = await fetch(`${GITHUB_API_BASE}/gists/${gistId.trim()}`, {
    method: 'GET',
    headers: buildHeaders(token),
    cache: 'no-store'
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub Gist fetch failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const file = data?.files?.[GIST_FILENAME];
  if (!file) {
    throw new Error(`File "${GIST_FILENAME}" not found in Gist ${gistId}.`);
  }

  let content: string = file.content || '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url, { cache: 'no-store' });
    if (!rawRes.ok) {
      throw new Error(`Failed to fetch raw Gist file (${rawRes.status}).`);
    }
    content = await rawRes.text();
  }

  const parsed = JSON.parse(content);
  if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.goals)) {
    throw new Error('Invalid planner-data.json format in Gist.');
  }

  return parsed as SyncedPlannerPayload;
}

export async function pushGistState(
  token: string,
  gistId: string,
  payload: SyncedPlannerPayload
): Promise<SyncedPlannerPayload> {
  const body = {
    description: 'Goal-Driven Task Manager Cloud Sync',
    files: {
      [GIST_FILENAME]: {
        content: JSON.stringify(payload, null, 2)
      }
    }
  };

  const res = await fetch(`${GITHUB_API_BASE}/gists/${gistId.trim()}`, {
    method: 'PATCH',
    headers: buildHeaders(token),
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub Gist update failed (${res.status}): ${errText}`);
  }

  return payload;
}

export async function createSecretGist(
  token: string,
  payload: SyncedPlannerPayload
): Promise<{ gistId: string; payload: SyncedPlannerPayload }> {
  const body = {
    description: 'Goal-Driven Task Manager Cloud Sync (Private)',
    public: false,
    files: {
      [GIST_FILENAME]: {
        content: JSON.stringify(payload, null, 2)
      }
    }
  };

  const res = await fetch(`${GITHUB_API_BASE}/gists`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Secret Gist (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return { gistId: data.id, payload };
}
