// Lightweight bridge for the standalone iOS wrapper (WKWebView).
// Completely safe no-op on normal desktop/mobile browsers.

export interface NativeMonthlyGoalItem {
  label: string;
  count: number;
  minutes: number;
}

export interface NativeMasterSnapshot {
  taskId: string | null;
  title: string;
  shadowTitle?: string | null;
  goalName?: string | null;
  isRunning: boolean;
  timerStartedAtIso?: string | null;
  accumulatedSeconds: number;
  estimatedMinutes: number;
  prevTitle?: string | null;
  nextTitle?: string | null;
  endedEvents: number;
  dueEvents: number;
  nextEvents: number;
  invGoals: number;
  invTasks: number;
  invHours: string;
  topMonthlyGoals?: NativeMonthlyGoalItem[];
}

export interface NativeScheduleNotificationPayload {
  id: string;
  title: string;
  body: string;
  fireAtIso: string;
  taskId?: string | null;
  withTaskActions?: boolean;
  urgent?: boolean;
  alarmSound?: boolean;
  category?: string | null;
}

interface WebKitBridge {
  messageHandlers?: {
    taskManager?: {
      postMessage: (msg: unknown) => void;
    };
  };
}

declare global {
  interface Window {
    __IS_NATIVE_IOS_APP__?: boolean;
    __handleNativeAction?: (payload: { action: string; taskId?: string }) => void;
    webkit?: WebKitBridge;
  }
}

export function isNativeIOSApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.webkit?.messageHandlers?.taskManager);
}

function post(type: string, payload?: unknown) {
  if (!isNativeIOSApp()) return;
  try {
    window.webkit?.messageHandlers?.taskManager?.postMessage({ type, payload });
  } catch {
    // Ignore bridge errors gracefully
  }
}

export function syncNativeMasterSnapshot(snapshot: NativeMasterSnapshot) {
  post('syncSnapshot', snapshot);
}

export function scheduleNativeNotification(payload: NativeScheduleNotificationPayload) {
  post('scheduleNotification', payload);
}

export function replaceNativeNotificationsByPrefix(
  prefix: string,
  items: NativeScheduleNotificationPayload[]
) {
  post('replaceNotificationsByPrefix', { prefix, items });
}

export function cancelNativeNotification(id: string) {
  post('cancelNotification', { id });
}

export function cancelNativeNotificationsByPrefix(prefix: string) {
  post('cancelNotificationsByPrefix', { prefix });
}

export function endNativeLiveActivity() {
  post('endLiveActivity');
}

export function playNativeAlarmSound() {
  post('playAlarmSound');
}

export function stopNativeAlarmSound() {
  post('stopAlarmSound');
}
