import React, { useMemo, useState } from 'react';
import { usePlanner } from '../../context/PlannerContext';
import { StickyNote, Plus, Trash2, Search, Clock, Smartphone, Globe, AlertTriangle } from 'lucide-react';

export const NotesView: React.FC = () => {
  const {
    notes,
    addNote,
    deleteNote,
    goals,
    tasks,
    currentTask,
    gapLogs,
    openGapStartTime,
    clearGapLogs
  } = usePlanner();

  const [content, setContent] = useState('');
  const [noteType, setNoteType] = useState<'general' | 'task'>('general');
  const [selectedGoalId, setSelectedGoalId] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'general' | 'task'>('all');
  const [filterGoalId, setFilterGoalId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'goal' | 'task'>('newest');

  const liveTasks = tasks.filter(t => !t.isPastSnapshot);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    const chosenTask =
      noteType === 'task'
        ? liveTasks.find(t => t.id === (selectedTaskId || currentTask?.id))
        : undefined;
    const resolvedGoalId = selectedGoalId || chosenTask?.goalId || undefined;
    const resolvedGoalName = resolvedGoalId
      ? goals.find(g => g.id === resolvedGoalId)?.name
      : undefined;

    addNote({
      content: content.trim(),
      noteType: chosenTask ? 'task' : noteType,
      taskId: chosenTask?.id,
      taskTitle: chosenTask?.title,
      goalId: resolvedGoalId,
      goalName: resolvedGoalName,
      source: 'web'
    });

    setContent('');
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = notes.filter(n => {
      if (filterType !== 'all' && n.noteType !== filterType) return false;
      if (filterGoalId !== 'all' && n.goalId !== filterGoalId) return false;
      if (!q) return true;
      return (
        n.content.toLowerCase().includes(q) ||
        (n.taskTitle || '').toLowerCase().includes(q) ||
        (n.goalName || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      if (sortBy === 'goal') return (a.goalName || 'zzz').localeCompare(b.goalName || 'zzz');
      if (sortBy === 'task') return (a.taskTitle || 'zzz').localeCompare(b.taskTitle || 'zzz');
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [notes, searchQuery, filterType, filterGoalId, sortBy]);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-6xl mx-auto w-full font-sans space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <StickyNote className="w-6 h-6 text-amber-500" />
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Notes &amp; Audit Trail
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            General notes, active task notes (web &amp; iPhone Shortcuts), and automatic idle gap logs.
          </p>
        </div>
        <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          {notes.length} Notes &bull; {gapLogs.length} Audit Gaps
        </span>
      </div>

      {/* Add Note Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Add New Note
          </span>
          <div className="flex items-center space-x-2 text-xs">
            <button
              type="button"
              onClick={() => setNoteType('general')}
              className={`px-2.5 py-1 rounded-md font-semibold ${
                noteType === 'general'
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              General Note
            </button>
            <button
              type="button"
              onClick={() => {
                setNoteType('task');
                if (!selectedTaskId && currentTask) setSelectedTaskId(currentTask.id);
              }}
              className={`px-2.5 py-1 rounded-md font-semibold ${
                noteType === 'task'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Task Note
            </button>
          </div>
        </div>

        <textarea
          rows={3}
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder="Write your note here... Date, time, goal, and task metadata are attached automatically."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-amber-500 focus:outline-none"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Goal (Optional)
            </label>
            <select
              value={selectedGoalId}
              onChange={e => setSelectedGoalId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="">-- Auto / None --</option>
              {goals.map(g => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {noteType === 'task' ? (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Task
              </label>
              <select
                value={selectedTaskId || currentTask?.id || ''}
                onChange={e => setSelectedTaskId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="">-- Select Task --</option>
                {liveTasks.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div />
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!content.trim()}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-xs font-bold shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Save Note</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filter & Sort Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center gap-2.5 text-xs">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search notes, tasks, or goals..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
          />
        </div>

        <select
          value={filterType}
          onChange={e => setFilterType(e.target.value as any)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Types</option>
          <option value="task">Task Notes</option>
          <option value="general">General Notes</option>
        </select>

        <select
          value={filterGoalId}
          onChange={e => setFilterGoalId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Goals</option>
          {goals.map(g => (
            <option key={g.id} value={g.id}>
              {g.name.split('—')[0].trim()}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={e => setSortBy(e.target.value as any)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
        >
          <option value="newest">Sort: Newest First</option>
          <option value="oldest">Sort: Oldest First</option>
          <option value="goal">Sort: By Goal</option>
          <option value="task">Sort: By Task</option>
        </select>
      </div>

      {/* Notes List */}
      <div className="space-y-2.5">
        {filteredNotes.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-400">
            No notes match your filter yet. Add a note above, from the Active Task window, or via iPhone Shortcuts.
          </div>
        ) : (
          filteredNotes.map(n => (
            <div
              key={n.id}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                  {n.content}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className="inline-flex items-center space-x-1 text-slate-500 dark:text-slate-400">
                    <Clock className="w-3 h-3" />
                    <span>{new Date(n.createdAt).toLocaleString()}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-sans font-semibold ${
                      n.noteType === 'task'
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                    }`}
                  >
                    {n.noteType === 'task' ? 'Task Note' : 'General'}
                  </span>
                  {n.goalName && (
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 font-sans font-semibold">
                      Goal: {n.goalName.split('—')[0].trim()}
                    </span>
                  )}
                  {n.taskTitle && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 font-sans font-semibold">
                      Task: {n.taskTitle}
                    </span>
                  )}
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-sans">
                    {n.source === 'iphone_shortcut' ? (
                      <>
                        <Smartphone className="w-3 h-3 text-emerald-500" />
                        <span>iPhone Shortcut</span>
                      </>
                    ) : (
                      <>
                        <Globe className="w-3 h-3 text-blue-500" />
                        <span>Web</span>
                      </>
                    )}
                  </span>
                </div>
              </div>
              <button
                onClick={() => deleteNote(n.id)}
                title="Delete note"
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Automatic Gap Audit Log */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Automatic Gap Audit Log (No Active Task Pushed)
            </h3>
          </div>
          {gapLogs.length > 0 && (
            <button
              onClick={clearGapLogs}
              className="text-[11px] font-semibold text-rose-600 hover:underline"
            >
              Clear Logs
            </button>
          )}
        </div>
        <div className="p-4 space-y-2 text-xs font-mono">
          {openGapStartTime && (
            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200">
              ⏱ Current Open Gap: started at {new Date(openGapStartTime).toLocaleString()} (will close automatically when a task is pushed).
            </div>
          )}
          {gapLogs.length === 0 ? (
            <p className="text-slate-400 font-sans italic">No completed idle gaps recorded yet.</p>
          ) : (
            gapLogs.slice(0, 30).map(g => (
              <div
                key={g.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-100">{g.date}</span>
                  <span className="text-slate-500 ml-2">
                    {new Date(g.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} &rarr;{' '}
                    {new Date(g.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {g.note && <span className="text-slate-600 dark:text-slate-300 font-sans ml-2">&bull; {g.note}</span>}
                </div>
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 font-bold">
                  {g.durationMinutes}m gap
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
