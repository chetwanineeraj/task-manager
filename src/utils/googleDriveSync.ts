import { PlannerBackupPayload } from './backupUtils';

const DRIVE_CONFIG_KEY = 'goal_driven_planner_state_v1_gdrive_config';
const DRIVE_FOLDER_NAME = 'Task Manager Backups';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

export interface GoogleDriveConfig {
  clientId: string;
  lastBackupAt?: string;
}

export interface GoogleDriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleOAuthGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (resp: GoogleTokenResponse) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => {
        requestAccessToken: (opts?: { prompt?: string }) => void;
      };
      revoke?: (token: string, done?: () => void) => void;
    };
  };
}

let inMemoryToken = '';
let inMemoryTokenExpiresAt = 0;
let gisScriptPromise: Promise<void> | null = null;

export function loadGoogleDriveConfig(): GoogleDriveConfig {
  const raw = localStorage.getItem(DRIVE_CONFIG_KEY);
  if (!raw) return { clientId: '' };
  try {
    const parsed = JSON.parse(raw);
    return {
      clientId: typeof parsed.clientId === 'string' ? parsed.clientId : '',
      lastBackupAt: typeof parsed.lastBackupAt === 'string' ? parsed.lastBackupAt : undefined
    };
  } catch {
    return { clientId: '' };
  }
}

export function saveGoogleDriveConfig(config: GoogleDriveConfig): void {
  localStorage.setItem(DRIVE_CONFIG_KEY, JSON.stringify(config));
}

export function hasActiveDriveToken(): boolean {
  return Boolean(inMemoryToken && Date.now() < inMemoryTokenExpiresAt - 15000);
}

export function clearDriveToken(): void {
  const tokenToRevoke = inMemoryToken;
  inMemoryToken = '';
  inMemoryTokenExpiresAt = 0;
  const g = (window as unknown as { google?: GoogleOAuthGlobal }).google;
  if (tokenToRevoke && g?.accounts?.oauth2?.revoke) {
    try {
      g.accounts.oauth2.revoke(tokenToRevoke);
    } catch {
      // ignore revoke errors
    }
  }
}

export function loadGisScript(): Promise<void> {
  const g = (window as unknown as { google?: GoogleOAuthGlobal }).google;
  if (g?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Google Identity Services script.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Failed to load Google Identity Services script. Check your network.'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

export async function requestGoogleDriveToken(
  clientId: string,
  promptMode: '' | 'consent' | 'select_account' = ''
): Promise<string> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw new Error('Enter your Google Cloud OAuth Client ID first.');
  }

  if (promptMode === '' && hasActiveDriveToken()) {
    return inMemoryToken;
  }

  await loadGisScript();
  const g = (window as unknown as { google?: GoogleOAuthGlobal }).google;
  const initTokenClient = g?.accounts?.oauth2?.initTokenClient;
  if (!initTokenClient) {
    throw new Error('Google Identity Services did not initialize properly.');
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = initTokenClient({
      client_id: cleanClientId,
      scope: DRIVE_SCOPE,
      callback: resp => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google Drive sign-in failed.'));
          return;
        }
        const ttlMs = (Number(resp.expires_in) || 3600) * 1000;
        inMemoryToken = resp.access_token;
        inMemoryTokenExpiresAt = Date.now() + ttlMs;
        resolve(resp.access_token);
      },
      error_callback: err => {
        reject(new Error(err?.message || err?.type || 'Google sign-in popup closed or blocked.'));
      }
    });

    tokenClient.requestAccessToken(promptMode ? { prompt: promptMode } : {});
  });
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {})
    }
  });
  if (res.status === 401) {
    inMemoryToken = '';
    inMemoryTokenExpiresAt = 0;
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive API error (${res.status}): ${errText || res.statusText}`);
  }
  return res;
}

async function findOrCreateBackupFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent(
    `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&spaces=drive`,
    accessToken
  );
  const searchJson = (await searchRes.json()) as { files?: { id: string; name: string }[] };
  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder'
    })
  });
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function listDriveBackups(accessToken: string): Promise<GoogleDriveBackupFile[]> {
  const folderId = await findOrCreateBackupFolder(accessToken);
  const query = encodeURIComponent(
    `'${folderId}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&pageSize=20&fields=files(id,name,modifiedTime,size)`,
    accessToken
  );
  const data = (await res.json()) as { files?: GoogleDriveBackupFile[] };
  return data.files || [];
}

export async function uploadDriveBackup(
  accessToken: string,
  filename: string,
  payload: PlannerBackupPayload
): Promise<GoogleDriveBackupFile> {
  const folderId = await findOrCreateBackupFolder(accessToken);
  const boundary = `-------taskmgr-${Date.now()}`;
  const metadata = JSON.stringify({
    name: filename,
    parents: [folderId],
    mimeType: 'application/json'
  });
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(payload, null, 2)}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size',
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary="${boundary}"`
      },
      body
    }
  );
  return (await res.json()) as GoogleDriveBackupFile;
}

export async function downloadDriveBackup(accessToken: string, fileId: string): Promise<string> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  return res.text();
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE'
  });
}
