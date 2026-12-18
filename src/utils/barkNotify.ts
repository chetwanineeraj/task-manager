export interface BarkConfig {
  enabled: boolean;
  serverUrl: string; // e.g. https://api.day.app
  deviceKey: string;
}

export const DEFAULT_BARK_CONFIG: BarkConfig = {
  enabled: false,
  serverUrl: 'https://api.day.app',
  deviceKey: ''
};

export async function sendBarkPush(
  config: BarkConfig,
  params: {
    title: string;
    body: string;
    level?: 'active' | 'timeSensitive' | 'passive' | 'critical';
    group?: string;
    url?: string;
    sound?: string;
  }
): Promise<boolean> {
  const key = config.deviceKey.trim();
  if (!config.enabled || !key) return false;

  const base = (config.serverUrl || 'https://api.day.app').trim().replace(/\/+$/, '');
  const endpoint = `${base}/${encodeURIComponent(key)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      title: params.title,
      body: params.body,
      level: params.level || 'timeSensitive',
      group: params.group || 'TaskManager',
      sound: params.sound || 'alarm',
      ...(params.url ? { url: params.url } : {})
    })
  });

  if (!res.ok) {
    throw new Error(`Bark push failed (${res.status})`);
  }
  return true;
}
