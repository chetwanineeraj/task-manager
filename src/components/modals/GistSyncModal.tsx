import React, { useEffect, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { formatDate } from '../../utils/dateUtils';
import { downloadIcsFile, generateScheduleIcs, getMonthRangeForDate } from '../../utils/icsExport';
import { isNativeIOSApp, scheduleNativeNotification } from '../../utils/iosBridge';
import {
  Cloud,
  CheckCircle2,
  AlertCircle,
  Download,
  Copy,
  RefreshCw,
  Upload,
  Eye,
  EyeOff,
  X,
  PlusCircle,
  Calendar
} from 'lucide-react';

interface GistSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GistSyncModal: React.FC<GistSyncModalProps> = ({ isOpen, onClose }) => {
  const {
    gistConfig,
    setGistConfig,
    gistSyncStatus,
    gistSyncError,
    syncPullFromGist,
    syncPushToGist,
    createAndBindSecretGist,
    barkConfig,
    setBarkConfig,
    sendBarkNotification
  } = usePlanner();

  const [token, setToken] = useState(gistConfig.token);
  const [gistId, setGistId] = useState(gistConfig.gistId);
  const [autoSync, setAutoSync] = useState(gistConfig.autoSync);
  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const [exportDate, setExportDate] = useState(() => formatDate(new Date()));

  const { tasks, routines, dayEvents, dayClassifications } = usePlanner();

  useEffect(() => {
    if (isOpen) {
      setToken(gistConfig.token);
      setGistId(gistConfig.gistId);
      setAutoSync(gistConfig.autoSync);
      setLocalMsg(null);
    }
  }, [isOpen, gistConfig]);

  if (!isOpen) return null;

  const buildDraftConfig = () => ({
    ...gistConfig,
    token: token.trim(),
    gistId: gistId.trim(),
    autoSync
  });

  const handleSaveConfig = () => {
    const next = buildDraftConfig();
    setGistConfig(next);
    return next;
  };

  const handleCreateGist = async () => {
    if (!token.trim()) {
      setLocalMsg('Enter your GitHub Personal Access Token (gist scope) first.');
      return;
    }
    try {
      const createdId = await createAndBindSecretGist(token.trim());
      setGistId(createdId);
      setLocalMsg(`Secret Gist created (${createdId}) and synced!`);
    } catch (err: any) {
      setLocalMsg(err?.message || 'Failed to create Secret Gist.');
    }
  };

  const handlePull = async () => {
    const next = buildDraftConfig();
    try {
      await syncPullFromGist(next, true);
      setLocalMsg('Pulled latest planner data from Secret Gist.');
    } catch (err: any) {
      setLocalMsg(err?.message || 'Failed to pull from Secret Gist.');
    }
  };

  const handlePush = async () => {
    const next = buildDraftConfig();
    try {
      await syncPushToGist(next);
      setLocalMsg('Pushed current planner data to Secret Gist.');
    } catch (err: any) {
      setLocalMsg(err?.message || 'Failed to push to Secret Gist.');
    }
  };

  const secretsPayload = JSON.stringify(
    {
      githubToken: token.trim(),
      gistId: gistId.trim(),
      gistFilename: 'planner-data.json',
      githubPagesUrl: window.location.origin + window.location.pathname,
      tailscaleFallbackIp: '100.82.70.38'
    },
    null,
    2
  );

  const handleCopySecrets = async () => {
    await navigator.clipboard.writeText(secretsPayload);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadSecrets = () => {
    const blob = new Blob([secretsPayload + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'secrets.local.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportIcs = (scope: 'day' | 'month') => {
    const targetDate = exportDate || formatDate(new Date());
    const { startDateStr, endDateStr } =
      scope === 'month'
        ? getMonthRangeForDate(targetDate)
        : { startDateStr: targetDate, endDateStr: targetDate };

    const { icsContent, eventCount } = generateScheduleIcs({
      tasks,
      routines,
      dayEvents,
      dayClassifications,
      startDateStr,
      endDateStr
    });

    if (eventCount === 0) {
      setLocalMsg(`No tasks, reminders, routines, or events scheduled for ${scope === 'month' ? startDateStr.slice(0, 7) : targetDate}.`);
      return;
    }

    const filename =
      scope === 'month'
        ? `task-manager-${startDateStr.slice(0, 7)}.ics`
        : `task-manager-${targetDate}.ics`;
    downloadIcsFile(filename, icsContent);
    setLocalMsg(`Exported ${eventCount} scheduled item(s) to ${filename}.`);
  };

  const scrollInputIntoView = (e: React.FocusEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    window.setTimeout(() => {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 250);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg max-h-[88dvh] flex flex-col my-2 sm:my-auto overflow-hidden font-sans">
        <div className="shrink-0 flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2">
            <Cloud className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                GitHub Secret Gist Cloud Sync
              </h2>
              <p className="text-[11px] text-slate-500">
                Syncs browser &amp; iOS Scriptable widget via private GitHub Gist
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className="overflow-y-auto overscroll-contain p-4 sm:p-6 pb-24 sm:pb-6 space-y-3 sm:space-y-4 text-xs"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* Status */}
          {gistSyncError && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{gistSyncError}</span>
            </div>
          )}

          {localMsg && !gistSyncError && (
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-start space-x-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{localMsg}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              GitHub Personal Access Token (<code className="font-mono">gist</code> scope)
            </label>
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={e => setToken(e.target.value)}
                onFocus={scrollInputIntoView}
                placeholder="ghp_... or github_pat_..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 pr-9 text-xs font-mono text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Secret Gist ID (leave blank to create a new one)
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                value={gistId}
                onChange={e => setGistId(e.target.value)}
                onFocus={scrollInputIntoView}
                placeholder="e.g. a1b2c3d4e5f6..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCreateGist}
                disabled={gistSyncStatus === 'syncing'}
                className="flex items-center space-x-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Create Secret Gist</span>
              </button>
            </div>
          </div>

          <label className="flex items-center space-x-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSync}
              onChange={e => setAutoSync(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Auto-sync changes (auto-push on edits &amp; auto-pull every 30s / focus)</span>
          </label>

          {gistConfig.lastSyncedAt && (
            <div className="text-[11px] font-mono text-slate-500">
              Last synced: {new Date(gistConfig.lastSyncedAt).toLocaleString()}
            </div>
          )}

          {/* Sync Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handlePush}
              disabled={!token.trim() || !gistId.trim() || gistSyncStatus === 'syncing'}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Push Local &rarr; Gist</span>
            </button>
            <button
              type="button"
              onClick={handlePull}
              disabled={!token.trim() || !gistId.trim() || gistSyncStatus === 'syncing'}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${gistSyncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span>Pull Gist &rarr; Local</span>
            </button>
          </div>

          {/* Local Backup / Scriptable Copy */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-300">
              Save / Copy Config for <code className="font-mono">secrets.local.json</code> &amp; Scriptable:
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleCopySecrets}
                className="flex items-center space-x-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? 'Copied!' : 'Copy Config JSON'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSecrets}
                className="flex items-center space-x-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download secrets.local.json</span>
              </button>
            </div>
          </div>

          {/* Optional iPhone / Calendar .ics Export */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center space-x-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>iPhone Schedule Export (.ics):</span>
              </div>
              <input
                type="date"
                value={exportDate}
                onChange={e => setExportDate(e.target.value)}
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-mono text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportIcs('day')}
                className="flex items-center space-x-1 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 font-semibold text-indigo-700 dark:text-indigo-300"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Day (.ics)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportIcs('month')}
                className="flex items-center space-x-1 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 font-semibold text-indigo-700 dark:text-indigo-300"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Month (.ics)</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Includes tasks, reminders, routines &amp; day events with alerts. For native Apple Reminders sync, run Scriptable with{' '}
              <code className="font-mono">sync:day</code> or <code className="font-mono">sync:month</code>.
            </p>
          </div>

          {/* Bark iOS Push Notifications */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                📲 Bark iOS Push Alerts (Time-Sensitive)
              </span>
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={barkConfig.enabled}
                  onChange={e => setBarkConfig(prev => ({ ...prev, enabled: e.target.checked }))}
                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="text-[11px] font-semibold">Enable</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={barkConfig.serverUrl}
                onChange={e => setBarkConfig(prev => ({ ...prev, serverUrl: e.target.value }))}
                placeholder="https://api.day.app"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-mono"
              />
              <input
                type="password"
                value={barkConfig.deviceKey}
                onChange={e => setBarkConfig(prev => ({ ...prev, deviceKey: e.target.value }))}
                placeholder="Bark Device Key..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-mono"
              />
            </div>
            <button
              type="button"
              disabled={!barkConfig.enabled || !barkConfig.deviceKey.trim()}
              onClick={async () => {
                try {
                  await sendBarkNotification('Task Manager Connected', 'Bark Time-Sensitive push alerts are working!', 'timeSensitive');
                  setLocalMsg('Test Bark push sent to iPhone!');
                } catch (err: any) {
                  setLocalMsg(err?.message || 'Bark push failed.');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-[11px] font-semibold"
            >
              Send Test Bark Alert
            </button>
          </div>

          {isNativeIOSApp() && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                🔔 Native iOS Notification Test
              </div>
              <p className="text-[11px] text-slate-500">
                Fires a notification with sound and <strong>Start / Stop</strong>, <strong>↩ Queue</strong>, and <strong>✓ Complete</strong> actions in 5 seconds (lock screen or pull down banner to see buttons).
              </p>
              <button
                type="button"
                onClick={() => {
                  scheduleNativeNotification({
                    id: `test-alarm-${Date.now()}`,
                    title: '⏰ Test Alarm: Task Manager',
                    body: 'Hold or pull down this notification to tap Start / Stop, Queue, or Complete.',
                    fireAtIso: new Date(Date.now() + 5000).toISOString(),
                    withTaskActions: true,
                    urgent: true
                  });
                  setLocalMsg('Test iOS notification scheduled — fires in 5 seconds!');
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold"
              >
                Send Test Notification (5s)
              </button>
            </div>
          )}

          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                handleSaveConfig();
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-semibold hover:bg-slate-800"
            >
              Save &amp; Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
