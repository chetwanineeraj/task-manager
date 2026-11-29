import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  FolderOpen,
  HardDrive,
  HelpCircle,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import {
  deleteLocalSnapshot,
  formatBackupFilename,
  listLocalSnapshots,
  LocalBackupSnapshot,
  saveLocalSnapshot
} from '../../utils/backupUtils';
import {
  clearDriveToken,
  deleteDriveBackup,
  downloadDriveBackup,
  GoogleDriveBackupFile,
  hasActiveDriveToken,
  listDriveBackups,
  loadGoogleDriveConfig,
  requestGoogleDriveToken,
  saveGoogleDriveConfig,
  uploadDriveBackup
} from '../../utils/googleDriveSync';

interface BackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type BackupTab = 'local' | 'gdrive';

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({ isOpen, onClose }) => {
  const {
    goals,
    tasks,
    routines,
    dayEvents,
    buildBackupPayload,
    restoreBackupPayload
  } = usePlanner();

  const [activeTab, setActiveTab] = useState<BackupTab>('local');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Local Storage Snapshots & File Backup
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [snapshots, setSnapshots] = useState<LocalBackupSnapshot[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Google Drive Direct OAuth & Backups
  const [clientId, setClientId] = useState('');
  const [lastDriveBackupAt, setLastDriveBackupAt] = useState<string | undefined>(undefined);
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveFiles, setDriveFiles] = useState<GoogleDriveBackupFile[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const [showSetupHelp, setShowSetupHelp] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSnapshots(listLocalSnapshots());
    const driveCfg = loadGoogleDriveConfig();
    setClientId(driveCfg.clientId);
    setLastDriveBackupAt(driveCfg.lastBackupAt);
    setDriveConnected(hasActiveDriveToken());
    setStatusMsg(null);
    setErrorMsg(null);

    if (hasActiveDriveToken() && driveCfg.clientId) {
      requestGoogleDriveToken(driveCfg.clientId, '')
        .then(token => listDriveBackups(token))
        .then(files => setDriveFiles(files))
        .catch(() => {
          // Silently ignore if token expired; user can click Connect
          setDriveConnected(false);
        });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
  };

  const showError = (err: unknown, fallback: string) => {
    setStatusMsg(null);
    setErrorMsg(err instanceof Error ? err.message : fallback);
  };

  // --- Local Storage & JSON File Handlers ---
  const handleSaveSnapshot = () => {
    try {
      const payload = buildBackupPayload();
      const next = saveLocalSnapshot(snapshotLabel, payload);
      setSnapshots(next);
      setSnapshotLabel('');
      showSuccess('Saved snapshot to browser localStorage.');
    } catch (err) {
      showError(err, 'Failed to save snapshot.');
    }
  };

  const handleRestoreSnapshot = (snap: LocalBackupSnapshot) => {
    try {
      restoreBackupPayload(snap.payload, { autoSavePreRestore: true });
      setSnapshots(listLocalSnapshots());
      showSuccess(`Restored "${snap.label}" (auto-backup created before restore).`);
    } catch (err) {
      showError(err, 'Failed to restore snapshot.');
    }
  };

  const handleDeleteSnapshot = (id: string) => {
    setSnapshots(deleteLocalSnapshot(id));
    showSuccess('Snapshot deleted from localStorage.');
  };

  const handleDownloadJsonFile = () => {
    try {
      const payload = buildBackupPayload();
      const filename = formatBackupFilename();
      const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], {
        type: 'application/json'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      showSuccess(`Downloaded backup file "${filename}".`);
    } catch (err) {
      showError(err, 'Failed to export JSON backup.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      restoreBackupPayload(text, { autoSavePreRestore: true });
      setSnapshots(listLocalSnapshots());
      showSuccess(`Restored backup from "${file.name}" (auto-backup saved in localStorage).`);
    } catch (err) {
      showError(err, 'Invalid JSON backup file.');
    }
  };

  // --- Google Drive Handlers ---
  const persistClientId = (cleanId: string, backupAt?: string) => {
    saveGoogleDriveConfig({
      clientId: cleanId,
      lastBackupAt: backupAt ?? lastDriveBackupAt
    });
  };

  const handleConnectDrive = async () => {
    const cleanId = clientId.trim();
    if (!cleanId) {
      showError(new Error('Enter your Google Cloud OAuth Client ID first.'), 'Missing Client ID.');
      return;
    }
    persistClientId(cleanId);
    setDriveBusy(true);
    try {
      const token = await requestGoogleDriveToken(cleanId, hasActiveDriveToken() ? '' : 'select_account');
      setDriveConnected(true);
      const files = await listDriveBackups(token);
      setDriveFiles(files);
      showSuccess(`Connected to Google Drive (${files.length} backup file(s) found).`);
    } catch (err) {
      setDriveConnected(false);
      showError(err, 'Failed to connect to Google Drive.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDisconnectDrive = () => {
    clearDriveToken();
    setDriveConnected(false);
    setDriveFiles([]);
    showSuccess('Disconnected Google Drive session.');
  };

  const handleRefreshDriveList = async () => {
    const cleanId = clientId.trim();
    persistClientId(cleanId);
    setDriveBusy(true);
    try {
      const token = await requestGoogleDriveToken(cleanId, '');
      setDriveConnected(true);
      const files = await listDriveBackups(token);
      setDriveFiles(files);
      showSuccess(`Refreshed Google Drive backups (${files.length} file(s)).`);
    } catch (err) {
      showError(err, 'Failed to list Google Drive backups.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleBackupToDrive = async () => {
    const cleanId = clientId.trim();
    persistClientId(cleanId);
    setDriveBusy(true);
    try {
      const token = await requestGoogleDriveToken(cleanId, '');
      setDriveConnected(true);
      const payload = buildBackupPayload();
      const filename = formatBackupFilename();
      const uploaded = await uploadDriveBackup(token, filename, payload);
      const nowIso = new Date().toISOString();
      setLastDriveBackupAt(nowIso);
      persistClientId(cleanId, nowIso);
      const files = await listDriveBackups(token);
      setDriveFiles(files);
      showSuccess(`Uploaded "${uploaded.name}" to Google Drive folder "Task Manager Backups".`);
    } catch (err) {
      showError(err, 'Failed to upload backup to Google Drive.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestoreFromDrive = async (file: GoogleDriveBackupFile) => {
    const cleanId = clientId.trim();
    setDriveBusy(true);
    try {
      const token = await requestGoogleDriveToken(cleanId, '');
      const content = await downloadDriveBackup(token, file.id);
      restoreBackupPayload(content, { autoSavePreRestore: true });
      setSnapshots(listLocalSnapshots());
      showSuccess(`Restored "${file.name}" from Google Drive (auto-backup saved in localStorage).`);
    } catch (err) {
      showError(err, `Failed to restore "${file.name}" from Google Drive.`);
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDeleteFromDrive = async (file: GoogleDriveBackupFile) => {
    const cleanId = clientId.trim();
    setDriveBusy(true);
    try {
      const token = await requestGoogleDriveToken(cleanId, '');
      await deleteDriveBackup(token, file.id);
      setDriveFiles(prev => prev.filter(item => item.id !== file.id));
      showSuccess(`Deleted "${file.name}" from Google Drive.`);
    } catch (err) {
      showError(err, `Failed to delete "${file.name}" from Google Drive.`);
    } finally {
      setDriveBusy(false);
    }
  };

  const formatBytes = (sizeStr?: string) => {
    const n = Number(sizeStr);
    if (!Number.isFinite(n) || n <= 0) return '';
    return n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center space-x-2.5">
            <Database className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Backup &amp; Restore (Local Storage &amp; Google Drive)
              </h2>
              <p className="text-[11px] text-slate-500">
                Current state: {goals.length} goals • {tasks.length} tasks • {routines.length} routines • {dayEvents.length} events
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex space-x-2 bg-slate-50/50 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setActiveTab('local')}
            className={`flex items-center space-x-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'local'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Local Storage &amp; File ({snapshots.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gdrive')}
            className={`flex items-center space-x-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'gdrive'
                ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>Google Drive {driveConnected ? '• Connected' : ''}</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span className="break-words">{errorMsg}</span>
            </div>
          )}

          {statusMsg && !errorMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-start space-x-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span className="break-words">{statusMsg}</span>
            </div>
          )}

          {activeTab === 'local' && (
            <div className="space-y-5">
              {/* JSON File Backup & Restore */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>Export / Import JSON Backup File</span>
                  <span className="text-[11px] font-normal text-slate-500">
                    Works offline &amp; across devices
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadJsonFile}
                    className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Backup (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center space-x-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Restore from .json File</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Browser localStorage Snapshots */}
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    Browser LocalStorage Snapshots (last 10 kept)
                  </label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="text"
                      value={snapshotLabel}
                      onChange={e => setSnapshotLabel(e.target.value)}
                      placeholder="Optional label (e.g. Before sprint replan)"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveSnapshot}
                      className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-semibold shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Snapshot</span>
                    </button>
                  </div>
                </div>

                {snapshots.length === 0 ? (
                  <div className="p-4 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
                    No localStorage snapshots yet. Click &ldquo;Save Snapshot&rdquo; to create a restore point.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                    {snapshots.map(snap => (
                      <div
                        key={snap.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {snap.label}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {new Date(snap.createdAt).toLocaleString()} • {snap.stats.goals} goals,{' '}
                            {snap.stats.tasks} tasks, {snap.stats.routines} routines,{' '}
                            {snap.stats.dayEvents} events
                          </div>
                        </div>
                        <div className="flex items-center space-x-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRestoreSnapshot(snap)}
                            className="flex items-center space-x-1 px-2.5 py-1.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 font-semibold"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSnapshot(snap.id)}
                            title="Delete snapshot"
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'gdrive' && (
            <div className="space-y-4">
              {/* OAuth Client ID */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Google Cloud OAuth Client ID
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowSetupHelp(!showSetupHelp)}
                    className="flex items-center space-x-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{showSetupHelp ? 'Hide setup steps' : 'How to get a Client ID'}</span>
                  </button>
                </div>

                {showSetupHelp && (
                  <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-[11px] text-slate-700 dark:text-slate-300 space-y-1.5">
                    <div className="font-semibold text-blue-900 dark:text-blue-200">
                      One-time Google Cloud Console setup (free, uses least-privilege <code>drive.file</code> scope):
                    </div>
                    <ol className="list-decimal list-inside space-y-1">
                      <li>Open Google Cloud Console → create/select a project → enable <strong>Google Drive API</strong>.</li>
                      <li>Go to <strong>Google Auth platform / OAuth consent screen</strong> → External → add your Gmail as a Test User.</li>
                      <li>Create Credentials → <strong>OAuth client ID</strong> → Application type: <strong>Web application</strong>.</li>
                      <li>
                        Under <strong>Authorized JavaScript origins</strong>, add:
                        <div className="mt-1 font-mono bg-white/80 dark:bg-slate-900 px-2 py-1 rounded border border-blue-200 dark:border-blue-800">
                          {currentOrigin}
                          {currentOrigin !== 'https://chetwanineeraj.github.io' && ' , https://chetwanineeraj.github.io'}
                          {currentOrigin !== 'http://localhost:3000' && ' , http://localhost:3000'}
                        </div>
                      </li>
                      <li>Copy the generated Client ID ending in <code>.apps.googleusercontent.com</code> and paste it below.</li>
                    </ol>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={clientId}
                    onChange={e => {
                      setClientId(e.target.value);
                      saveGoogleDriveConfig({
                        clientId: e.target.value.trim(),
                        lastBackupAt: lastDriveBackupAt
                      });
                    }}
                    placeholder="1234567890-xxxx.apps.googleusercontent.com"
                    className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  {!driveConnected ? (
                    <button
                      type="button"
                      disabled={driveBusy || !clientId.trim()}
                      onClick={handleConnectDrive}
                      className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{driveBusy ? 'Connecting...' : 'Connect Google Drive'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={driveBusy}
                      onClick={handleDisconnectDrive}
                      className="flex items-center space-x-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={driveBusy || !clientId.trim()}
                    onClick={handleBackupToDrive}
                    className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>{driveBusy ? 'Working...' : 'Backup Now to Google Drive'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={driveBusy || !clientId.trim()}
                    onClick={handleRefreshDriveList}
                    className="flex items-center space-x-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-700 dark:text-slate-200 font-semibold"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${driveBusy ? 'animate-spin' : ''}`} />
                    <span>Refresh List</span>
                  </button>
                </div>
                {lastDriveBackupAt && (
                  <span className="text-[11px] font-mono text-slate-500">
                    Last Drive backup: {new Date(lastDriveBackupAt).toLocaleString()}
                  </span>
                )}
              </div>

              {/* Drive Files List */}
              {driveFiles.length === 0 ? (
                <div className="p-4 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
                  {driveConnected
                    ? 'No backup files found in Google Drive folder "Task Manager Backups" yet.'
                    : 'Connect Google Drive to view and restore cloud backups from "Task Manager Backups".'}
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {driveFiles.map(file => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {file.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(file.modifiedTime).toLocaleString()}
                          {file.size ? ` • ${formatBytes(file.size)}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={driveBusy}
                          onClick={() => handleRestoreFromDrive(file)}
                          className="flex items-center space-x-1 px-2.5 py-1.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 font-semibold"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          disabled={driveBusy}
                          onClick={() => handleDeleteFromDrive(file)}
                          title="Delete from Google Drive"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500">
          <span>Restoring saves an automatic recovery snapshot in localStorage first.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
