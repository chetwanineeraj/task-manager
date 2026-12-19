// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: blue; icon-glyph: tasks;

/**
 * Goal-Driven Task Manager — iOS Home Screen & Lock Screen Widget (Scriptable)
 *
 * Syncs with your private GitHub Secret Gist (`planner-data.json`) shared with
 * the GitHub Pages web app (works even when your Mac is off).
 * Also includes your Mac's Tailscale IP (100.82.70.38) as fallback Web App URL.
 *
 * Setup:
 * 1. In the Task Manager web app, click "Gist Sync" -> enter your GitHub PAT (`gist` scope)
 *    and create/connect your Secret Gist.
 * 2. Paste your token & Gist ID below (or just run this script once in Scriptable
 *    and enter them at the secure Keychain prompt).
 */

const DEFAULT_CONFIG = {
  githubToken: "", // Optional: paste GitHub PAT here, or leave blank to use iOS Keychain prompt
  gistId: "",      // Optional: paste Secret Gist ID here, or leave blank to use iOS Keychain prompt
  gistFilename: "planner-data.json",
  remindersListName: "Task Manager", // Apple Reminders list name (falls back to default list if not found)
  githubPagesUrl: "https://chetwanineeraj.github.io/task-manager/",
  tailscaleIp: "100.82.70.38",
  tailscalePort: 3000
};

const KEYCHAIN_TOKEN_KEY = "gt_task_manager_github_token";
const KEYCHAIN_GIST_KEY = "gt_task_manager_gist_id";
const CONFIG_FILENAME = "gt_task_manager_config.json";

// ============================================================================
// Credentials & Gist API
// ============================================================================

function readConfigFile() {
  const managers = [];
  try { managers.push(FileManager.iCloud()); } catch (_) {}
  try { managers.push(FileManager.local()); } catch (_) {}

  for (const fm of managers) {
    try {
      const path = fm.joinPath(fm.documentsDirectory(), CONFIG_FILENAME);
      if (fm.fileExists(path)) {
        const raw = fm.readString(path);
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            token: String(parsed.githubToken || parsed.token || "").trim(),
            gistId: String(parsed.gistId || "").trim()
          };
        }
      }
    } catch (_) {}
  }
  return { token: "", gistId: "" };
}

function saveStoredConfig(newToken, newGistId) {
  const token = String(newToken || "").trim();
  const gistId = String(newGistId || "").trim();

  if (token) {
    try { Keychain.set(KEYCHAIN_TOKEN_KEY, token); } catch (_) {}
  }
  if (gistId) {
    try { Keychain.set(KEYCHAIN_GIST_KEY, gistId); } catch (_) {}
  }

  const existing = readConfigFile();
  const merged = {
    githubToken: token || existing.token || "",
    gistId: gistId || existing.gistId || ""
  };

  const managers = [];
  try { managers.push(FileManager.iCloud()); } catch (_) {}
  try { managers.push(FileManager.local()); } catch (_) {}
  for (const fm of managers) {
    try {
      const path = fm.joinPath(fm.documentsDirectory(), CONFIG_FILENAME);
      fm.writeString(path, JSON.stringify(merged, null, 2));
    } catch (_) {}
  }
}

function getStoredConfig() {
  let token = String(DEFAULT_CONFIG.githubToken || "").trim();
  let gistId = String(args.widgetParameter || DEFAULT_CONFIG.gistId || "").trim();

  const fileCfg = readConfigFile();
  if (!token && fileCfg.token) token = fileCfg.token;
  if (!gistId && fileCfg.gistId) gistId = fileCfg.gistId;

  try {
    if (!token && Keychain.contains(KEYCHAIN_TOKEN_KEY)) {
      token = String(Keychain.get(KEYCHAIN_TOKEN_KEY) || "").trim();
    }
  } catch (_) {}
  try {
    if (!gistId && Keychain.contains(KEYCHAIN_GIST_KEY)) {
      gistId = String(Keychain.get(KEYCHAIN_GIST_KEY) || "").trim();
    }
  } catch (_) {}

  return {
    token,
    gistId,
    webAppUrl: DEFAULT_CONFIG.githubPagesUrl || `http://${DEFAULT_CONFIG.tailscaleIp}:${DEFAULT_CONFIG.tailscalePort}`
  };
}

async function promptForCredentials(force = false) {
  const current = getStoredConfig();
  if (!force && current.token && current.gistId) return current;

  const alert = new Alert();
  alert.title = "Task Manager Gist Sync";
  alert.message =
    "Enter GitHub Token & Secret Gist ID, OR copy secrets JSON and tap 'Paste Config from Clipboard'.\n" +
    "(Tip: you can also paste them directly into DEFAULT_CONFIG at lines 20-21.)";
  alert.addTextField("GitHub Token (ghp_... / gho_... / github_pat_...)", current.token);
  alert.addTextField("Secret Gist ID", current.gistId);
  alert.addAction("Save");
  alert.addAction("Paste Config from Clipboard");
  alert.addCancelAction("Cancel");

  const idx = await alert.presentAlert();
  if (idx === -1) return current;

  if (idx === 1) {
    const clip = String(Pasteboard.paste() || "").trim();
    try {
      const parsed = JSON.parse(clip);
      const t = String(parsed.githubToken || parsed.token || "").trim();
      const g = String(parsed.gistId || "").trim();
      if (t || g) {
        saveStoredConfig(t, g);
      } else {
        const err = new Alert();
        err.title = "Clipboard Missing Fields";
        err.message = "Copied JSON must contain githubToken (or token) and gistId.";
        err.addAction("OK");
        await err.presentAlert();
      }
    } catch (_) {
      const err = new Alert();
      err.title = "Invalid Clipboard JSON";
      err.message = "Copy the JSON contents of secrets.local.json (or use 'Copy Config JSON' in the web app's Gist Sync modal), then try again.";
      err.addAction("OK");
      await err.presentAlert();
    }
    return getStoredConfig();
  }

  const rawToken = alert.textFieldValue(0);
  const rawGist = alert.textFieldValue(1);
  const newToken = String(rawToken || "").trim();
  const newGistId = String(rawGist || "").trim();
  saveStoredConfig(newToken, newGistId);

  const saved = getStoredConfig();
  if (!saved.token || !saved.gistId) {
    const warn = new Alert();
    warn.title = "Could Not Save Both Values";
    warn.message =
      `Token: ${saved.token ? "saved" : "missing"}\n` +
      `Gist ID: ${saved.gistId ? "saved" : "missing"}\n\n` +
      "If iOS cleared the dialog text box, either use 'Paste Config from Clipboard' or paste githubToken & gistId directly into DEFAULT_CONFIG (lines 20-21) of the script.";
    warn.addAction("OK");
    await warn.presentAlert();
  }

  return saved;
}

async function fetchPlannerData(token, gistId) {
  const req = new Request(`https://api.github.com/gists/${gistId}?_=${Date.now()}`);
  req.method = "GET";
  req.headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Cache-Control": "no-cache",
    Pragma: "no-cache"
  };
  const data = await req.loadJSON();
  if (!data || !data.files || !data.files[DEFAULT_CONFIG.gistFilename]) {
    const msg = data && data.message ? data.message : `Missing ${DEFAULT_CONFIG.gistFilename}`;
    throw new Error(`Gist error: ${msg}`);
  }

  const file = data.files[DEFAULT_CONFIG.gistFilename];
  let content = file.content || "";
  if (file.truncated && file.raw_url) {
    const rawSep = file.raw_url.includes("?") ? "&" : "?";
    const rawReq = new Request(`${file.raw_url}${rawSep}_=${Date.now()}`);
    rawReq.headers = { "Cache-Control": "no-cache", Pragma: "no-cache" };
    content = await rawReq.loadString();
  }
  return JSON.parse(content);
}

async function savePlannerData(token, gistId, payload) {
  const req = new Request(`https://api.github.com/gists/${gistId}`);
  req.method = "PATCH";
  req.headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json"
  };
  req.body = JSON.stringify({
    description: "Goal-Driven Task Manager Cloud Sync",
    files: {
      [DEFAULT_CONFIG.gistFilename]: {
        content: JSON.stringify(payload, null, 2)
      }
    }
  });
  const res = await req.loadJSON();
  if (!res || !res.id) {
    throw new Error(res && res.message ? res.message : "Failed to update Gist");
  }
  return payload;
}

// ============================================================================
// Task / Reminder / Inventory Helpers (mirrors src/utils/dateUtils.ts)
// ============================================================================

function formatDateYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatTime12h(timeStr) {
  if (!timeStr) return "--:--";
  const str = String(timeStr).trim();
  const timePart = str.includes("T") ? str.split("T")[1] : str.includes(" ") ? str.split(" ")[1] : str;
  const parts = timePart.split(":");
  let h = parseInt(parts[0], 10);
  const m = parseInt(parts[1] || "0", 10);
  if (isNaN(h)) return str;
  const period = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${String(h).padStart(2, "0")}:${String(isNaN(m) ? 0 : m).padStart(2, "0")} ${period}`;
}

function computeEndDateTime(sdt, durationMinutes) {
  const [datePart, timePart = "10:00"] = sdt.trim().split(/[ T]/);
  const [hh, mm] = timePart.split(":").map(n => parseInt(n, 10) || 0);
  const totalEnd = Math.min(23 * 60 + 59, hh * 60 + mm + Math.max(0, durationMinutes || 0));
  const endH = String(Math.floor(totalEnd / 60)).padStart(2, "0");
  const endM = String(totalEnd % 60).padStart(2, "0");
  return `${datePart} ${endH}:${endM}`;
}

function isTaskRepeating(task) {
  if (task.repeat && task.repeat !== "none") return true;
  if (task.reminder && task.reminder.enabled && task.reminder.frequency !== "once") return true;
  return false;
}

function isTaskCompletedOnDate(task, dateStr) {
  if (isTaskRepeating(task)) {
    return Array.isArray(task.completedDates) && task.completedDates.includes(dateStr);
  }
  return task.status === "completed";
}

function isTaskSkippedOnDate(task, dateStr) {
  if (isTaskRepeating(task)) {
    return Array.isArray(task.skippedDates) && task.skippedDates.includes(dateStr);
  }
  return task.status === "skipped";
}

function isReminderForDate(reminder, targetDate, dayType) {
  if (!reminder || !reminder.enabled || !targetDate) return false;
  if (reminder.date && targetDate < reminder.date) return false;
  if (reminder.frequency === "once") {
    return !reminder.date || reminder.date === targetDate;
  }
  return matchesRecurrencePattern(reminder.date, reminder.frequency, targetDate, dayType);
}

function isDateInEffectiveRange(dateStr, effectiveFrom, effectiveUntil) {
  if (effectiveFrom && dateStr < effectiveFrom) return false;
  if (effectiveUntil && dateStr > effectiveUntil) return false;
  return true;
}

function isDefaultHolidayDate(dateStr) {
  try {
    const parts = dateStr.split("-");
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const d = new Date(year, month, day);
    const dow = d.getDay();
    if (dow === 0) return true;
    if (dow === 6) {
      const nthSat = Math.ceil(day / 7);
      if (nthSat === 2 || nthSat === 4) return true;
    }
  } catch (_) {}
  return false;
}

function resolveDayType(dateStr, dayClassifications) {
  if (dayClassifications && dayClassifications[dateStr]) {
    return dayClassifications[dateStr];
  }
  if (isDefaultHolidayDate(dateStr)) return "holiday";
  return "workday";
}

function matchesDayType(targetDayType, filter) {
  if (!filter || filter === "both") return true;
  if (filter === "workday") return targetDayType === "workday" || targetDayType === "partial";
  if (filter === "holiday") return targetDayType === "holiday";
  return true;
}

function matchesRecurrencePattern(anchorDate, frequency, targetDate, dayType) {
  if (frequency === "daily") return true;
  if (frequency === "weekday") return dayType !== "holiday";
  if (frequency === "holiday") return dayType === "holiday";
  try {
    if (frequency === "weekly") {
      const targetDay = new Date(`${targetDate}T00:00:00`).getDay();
      const anchorDay = new Date(`${anchorDate || targetDate}T00:00:00`).getDay();
      return targetDay === anchorDay;
    }
    if (frequency === "monthly") {
      const targetDayOfMonth = targetDate.split("-")[2];
      const anchorDayOfMonth = anchorDate ? anchorDate.split("-")[2] : targetDayOfMonth;
      return targetDayOfMonth === anchorDayOfMonth;
    }
    if (frequency === "yearly") {
      return targetDate.slice(5) === (anchorDate ? anchorDate.slice(5) : targetDate.slice(5));
    }
  } catch (_) {
    return anchorDate === targetDate;
  }
  return false;
}

function isEventForDate(ev, targetDate, dayType) {
  if (!ev || !targetDate) return false;
  if (!ev.repeat || ev.repeat === "none") return !ev.date || ev.date === targetDate;
  if (ev.date && targetDate < ev.date) return false;
  return matchesRecurrencePattern(ev.date, ev.repeat, targetDate, dayType);
}

function isTaskScheduledOnDate(task, dateStr, dayType) {
  if (task.isEmptyTimeTask) return false;
  if (task.status === "inventory" || task.status === "archived") return false;
  if (!isDateInEffectiveRange(dateStr, task.effectiveFrom, task.effectiveUntil)) return false;

  const taskSdt = task.sdt || "";
  const taskDate = taskSdt.split(" ")[0] || taskSdt.split("T")[0];

  if (task.repeat && task.repeat !== "none") {
    const startAnchor = taskDate || task.effectiveFrom;
    if (startAnchor && dateStr < startAnchor) return false;
    return matchesRecurrencePattern(startAnchor, task.repeat, dateStr, dayType);
  }

  if (task.itemType === "reminder") {
    if (task.reminder && task.reminder.enabled) {
      return isReminderForDate(task.reminder, dateStr, dayType);
    }
    return !taskDate || taskDate === dateStr;
  }

  const hasRepeatingReminder = Boolean(task.reminder && task.reminder.enabled && task.reminder.frequency !== "once");
  const anchorDate = task.effectiveFrom || (task.reminder && task.reminder.date);
  if (hasRepeatingReminder && (!anchorDate || taskDate === anchorDate)) {
    return isReminderForDate(task.reminder, dateStr, dayType);
  }

  if (taskDate === dateStr) return true;

  return isReminderForDate(task.reminder, dateStr, dayType);
}

const WEEKLY_CADENCE_DAYS = {
  1: [5],
  2: [2, 5],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 6],
  7: [0, 1, 2, 3, 4, 5, 6]
};

function isRoutineScheduledOnDate(routine, dateStr, dayType) {
  if (!isDateInEffectiveRange(dateStr, routine.effectiveFrom, routine.effectiveUntil)) return false;
  if (routine.startDate && dateStr < routine.startDate) return false;
  if (!matchesDayType(dayType, routine.dayTypeTag)) return false;

  const freq = String(routine.frequency || "daily").trim().toLowerCase();
  const anchorDate = routine.startDate || routine.effectiveFrom;

  if (freq === "daily" || freq === "every day") return true;
  if (freq === "weekly") return matchesRecurrencePattern(anchorDate, "weekly", dateStr);
  if (freq === "monthly") return matchesRecurrencePattern(anchorDate, "monthly", dateStr);
  if (freq === "yearly" || freq === "annually") return matchesRecurrencePattern(anchorDate, "yearly", dateStr);

  const perWeekMatch = freq.match(/^(\d+)\s*\/\s*week$/);
  if (perWeekMatch) {
    const count = Math.min(7, Math.max(1, parseInt(perWeekMatch[1], 10)));
    const dow = new Date(`${dateStr}T00:00:00`).getDay();
    return (WEEKLY_CADENCE_DAYS[count] || WEEKLY_CADENCE_DAYS[7]).includes(dow);
  }
  return true;
}

function isRoutineCompletedOnDate(routine, dateStr) {
  return Array.isArray(routine.completedDates) && routine.completedDates.includes(dateStr);
}

function extractTimePart(dateTimeStr) {
  if (!dateTimeStr) return "";
  const str = String(dateTimeStr).trim();
  if (str.includes("T")) return str.split("T")[1].slice(0, 5);
  if (str.includes(" ")) return str.split(" ").slice(1).join(" ");
  return str;
}

function parseTimeParts(timeStr, fallbackHour = 9, fallbackMinute = 0) {
  if (!timeStr || typeof timeStr !== "string") {
    return { hour: fallbackHour, minute: fallbackMinute };
  }
  const clean = timeStr.trim().toLowerCase();
  const isPM = clean.includes("pm") || clean.includes("p.m.");
  const isAM = clean.includes("am") || clean.includes("a.m.");
  const numeric = clean.replace(/[^\d:]/g, "").trim();
  if (!numeric) return { hour: fallbackHour, minute: fallbackMinute };

  const parts = numeric.split(":");
  let h = parseInt(parts[0], 10);
  let m = parts.length > 1 ? parseInt(parts[1], 10) : 0;
  if (isNaN(h)) return { hour: fallbackHour, minute: fallbackMinute };
  if (isNaN(m)) m = 0;

  if (isPM && h < 12) h += 12;
  else if (isAM && h === 12) h = 0;

  return {
    hour: Math.max(0, Math.min(23, h)),
    minute: Math.max(0, Math.min(59, m))
  };
}

function buildLocalDate(dateStr, timeStr, fallbackHour = 9) {
  const [y, m, d] = dateStr.split("-").map(n => parseInt(n, 10));
  const { hour, minute } = parseTimeParts(timeStr, fallbackHour, 0);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

function enumerateDateStrings(startDateStr, endDateStr) {
  const [sy, sm, sd] = startDateStr.split("-").map(Number);
  const [ey, em, ed] = endDateStr.split("-").map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const out = [];
  while (cursor <= end) {
    out.push(formatDateYMD(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

function getSyncDateRange(mode) {
  const now = new Date();
  const startDateStr = formatDateYMD(now);
  if (mode === "month") {
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { startDateStr, endDateStr: formatDateYMD(endOfMonth) };
  }
  if (mode === "week") {
    const endOfWeek = new Date(now);
    endOfWeek.setDate(now.getDate() + 6);
    return { startDateStr, endDateStr: formatDateYMD(endOfWeek) };
  }
  return { startDateStr, endDateStr: startDateStr };
}

// ============================================================================
// Apple Reminders Native Sync (Tasks, Reminders, Routines, Day Events)
// ============================================================================

const SYNC_TAG_REGEX = /\[TM-SYNC:([^:\]]+):([^:\]]+):(\d{4}-\d{2}-\d{2})\]/;

function buildSyncTag(kind, id, dateStr) {
  return `[TM-SYNC:${kind}:${id}:${dateStr}]`;
}

function collectReminderItemsForRange(payload, startDateStr, endDateStr) {
  const goals = Array.isArray(payload.goals) ? payload.goals : [];
  const allTasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const liveTasks = allTasks.filter(t => !t.isPastSnapshot);
  const routines = Array.isArray(payload.routines) ? payload.routines : [];
  const dayEvents = Array.isArray(payload.dayEvents) ? payload.dayEvents : [];
  const dayClassifications = payload.dayClassifications || {};
  const dates = enumerateDateStrings(startDateStr, endDateStr);

  const goalNameFor = goalId => {
    const g = goals.find(item => item.id === goalId);
    return g && g.name ? String(g.name).split("—")[0].trim() : "";
  };

  const desired = new Map();

  for (const dateStr of dates) {
    const dayType = resolveDayType(dateStr, dayClassifications);

    // 1. Tasks & Reminders (all reminders marked Urgent; dual Start + End alerts if start & end times exist)
    for (const task of liveTasks) {
      if (!isTaskScheduledOnDate(task, dateStr, dayType)) continue;
      if (isTaskCompletedOnDate(task, dateStr) || isTaskSkippedOnDate(task, dateStr)) continue;

      const remMatch = isReminderForDate(task.reminder, dateStr, dayType);
      const isReminder = Boolean((task.reminder && task.reminder.enabled) || task.itemType === "reminder");
      const startTimeStr = (remMatch && task.reminder && task.reminder.time) || extractTimePart(task.sdt) || "09:00";
      const dueDate = buildLocalDate(dateStr, startTimeStr, 9);
      const goalLabel = task.goalId ? goalNameFor(task.goalId) : "";
      const shadowTag = task.isShadow ? " [Shadow]" : "";

      const durationMins =
        (remMatch && task.reminder && task.reminder.durationMinutes) ||
        task.estimatedDuration ||
        0;

      let endDueDate = null;
      if (isReminder) {
        if (task.edt && task.edt.trim()) {
          const edtParts = task.edt.trim().split(/[ T]/);
          const edtDateStr = edtParts[0];
          const edtTimeStr = edtParts[1] || "";
          if (/^\d{4}-\d{2}-\d{2}$/.test(edtDateStr) && edtTimeStr) {
            const candidate = buildLocalDate(edtDateStr, edtTimeStr, 9);
            if (candidate.getTime() > dueDate.getTime()) {
              endDueDate = candidate;
            }
          }
        }
        if (!endDueDate && durationMins > 0) {
          endDueDate = new Date(dueDate.getTime() + durationMins * 60000);
        }
      }

      if (isReminder && endDueDate) {
        const startKey = `task_start:${task.id}:${dateStr}`;
        const startNotes = [buildSyncTag("task_start", task.id, dateStr), "Priority: URGENT (Start Alert)"];
        if (goalLabel) startNotes.push(`Goal: ${goalLabel}`);
        if (task.description) startNotes.push(task.description);

        desired.set(startKey, {
          key: startKey,
          dateStr,
          title: `🚨 [Start] ${task.title}${shadowTag}`,
          dueDate,
          notes: startNotes.join("\n"),
          priority: 1
        });

        const endDateStr = formatDateYMD(endDueDate);
        const endKey = `task_end:${task.id}:${dateStr}`;
        const endNotes = [buildSyncTag("task_end", task.id, dateStr), "Priority: URGENT (End Alert)"];
        if (goalLabel) endNotes.push(`Goal: ${goalLabel}`);
        if (task.description) endNotes.push(task.description);

        desired.set(endKey, {
          key: endKey,
          dateStr: endDateStr,
          title: `🔔 [End] ${task.title}${shadowTag}`,
          dueDate: endDueDate,
          notes: endNotes.join("\n"),
          priority: 1
        });
      } else {
        const key = `task:${task.id}:${dateStr}`;
        const tag = buildSyncTag("task", task.id, dateStr);
        const notesParts = [tag];
        if (isReminder) notesParts.push("Priority: URGENT");
        if (goalLabel) notesParts.push(`Goal: ${goalLabel}`);
        if (task.description) notesParts.push(task.description);

        desired.set(key, {
          key,
          dateStr,
          title: `${isReminder ? "🚨 " : ""}${task.title}${shadowTag}`,
          dueDate,
          notes: notesParts.join("\n"),
          priority: 1
        });
      }
    }

    // 2. Routines
    for (const routine of routines) {
      if (!isRoutineScheduledOnDate(routine, dateStr, dayType)) continue;
      if (isRoutineCompletedOnDate(routine, dateStr)) continue;

      const dueDate = buildLocalDate(dateStr, routine.time || "08:00", 8);
      const key = `routine:${routine.id}:${dateStr}`;
      const tag = buildSyncTag("routine", routine.id, dateStr);
      desired.set(key, {
        key,
        dateStr,
        title: `🔁 ${routine.name}`,
        dueDate,
        notes: `${tag}\nRoutine (${routine.frequency || "Daily"})`,
        priority: 1
      });
    }

    // 3. Day Events (with repeat frequency)
    for (const ev of dayEvents) {
      if (!isDateInEffectiveRange(dateStr, ev.effectiveFrom, ev.effectiveUntil)) continue;
      if (!isEventForDate(ev, dateStr, dayType)) continue;

      const dueDate = buildLocalDate(dateStr, ev.time || "09:00", 9);
      const key = `event:${ev.id}:${dateStr}`;
      const tag = buildSyncTag("event", ev.id, dateStr);
      const repeatLabel = ev.repeat && ev.repeat !== "none" ? ` · 🔁 ${ev.repeat}` : "";
      const shadowTag = ev.isShadow ? " [Shadow]" : "";
      desired.set(key, {
        key,
        dateStr,
        title: `📅 ${ev.title}${repeatLabel}${shadowTag}`,
        dueDate,
        notes: `${tag}\nDay Event (${ev.dayTypeLabel || "workday"})\nRepeat: ${ev.repeat || "none"}`,
        priority: 1
      });
    }
  }

  return desired;
}

async function resolveTargetRemindersList() {
  const targetName = String(DEFAULT_CONFIG.remindersListName || "Task Manager").trim().toLowerCase();
  const lists = await Calendar.forReminders();
  const matched = lists.find(c => String(c.title || "").trim().toLowerCase() === targetName);
  if (matched) return matched;
  return await Calendar.defaultForReminders();
}

async function syncScheduleToAppleReminders(payload, mode = "day") {
  const { startDateStr, endDateStr } = getSyncDateRange(mode);
  const targetList = await resolveTargetRemindersList();
  const existingReminders = await Reminder.allIncomplete([targetList]);
  const desired = collectReminderItemsForRange(payload, startDateStr, endDateStr);

  const existingByKey = new Map();
  let removed = 0;

  for (const rem of existingReminders) {
    const match = String(rem.notes || "").match(SYNC_TAG_REGEX);
    if (!match) continue;
    const key = `${match[1]}:${match[2]}:${match[3]}`;
    const itemDateStr = match[3];

    if (desired.has(key)) {
      if (!existingByKey.has(key)) {
        existingByKey.set(key, rem);
      } else {
        // Deduplicate if an earlier manual run left a copy
        await rem.remove();
        removed += 1;
      }
    } else if ((itemDateStr >= startDateStr && itemDateStr <= endDateStr) || itemDateStr < startDateStr) {
      // Remove reminders in synced window (or stale past ones) that were completed/skipped/removed
      await rem.remove();
      removed += 1;
    }
  }

  let created = 0;
  let updated = 0;

  for (const [key, item] of desired.entries()) {
    const existing = existingByKey.get(key);
    if (existing) {
      const existingTime = existing.dueDate ? existing.dueDate.getTime() : 0;
      const desiredTime = item.dueDate.getTime();
      const changed =
        existing.title !== item.title ||
        Math.abs(existingTime - desiredTime) > 1000 ||
        !existing.dueDateIncludesTime ||
        (existing.notes || "") !== item.notes;

      if (changed) {
        existing.title = item.title;
        existing.dueDate = item.dueDate;
        existing.dueDateIncludesTime = true;
        existing.notes = item.notes;
        existing.priority = item.priority;
        await existing.save();
        updated += 1;
      }
    } else {
      const rem = new Reminder();
      rem.calendar = targetList;
      rem.title = item.title;
      rem.dueDate = item.dueDate;
      rem.dueDateIncludesTime = true;
      rem.notes = item.notes;
      rem.priority = item.priority;
      await rem.save();
      created += 1;
    }
  }

  return {
    listTitle: targetList.title,
    mode,
    startDateStr,
    endDateStr,
    created,
    updated,
    removed,
    total: desired.size
  };
}

async function addNoteToActiveTaskFromIphone(token, gistId, noteText) {
  const cleanText = String(noteText || "").trim();
  if (!cleanText) {
    throw new Error("Note text is empty.");
  }

  const payload = await fetchPlannerData(token, gistId);
  const summary = deriveSummary(payload);
  const activeTask = summary.currentTask;
  const activeGoal = activeTask && activeTask.goalId
    ? (Array.isArray(payload.goals) ? payload.goals.find(g => g.id === activeTask.goalId) : null)
    : null;

  const newNote = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    content: cleanText,
    createdAt: new Date().toISOString(),
    noteType: activeTask ? "task" : "general",
    taskId: activeTask ? activeTask.id : undefined,
    taskTitle: activeTask ? activeTask.title : undefined,
    goalId: activeTask ? activeTask.goalId : undefined,
    goalName: activeGoal ? activeGoal.name : undefined,
    source: "iphone_shortcut"
  };

  const existingNotes = Array.isArray(payload.notes) ? payload.notes : [];
  const updatedPayload = {
    ...payload,
    updatedAt: new Date().toISOString(),
    notes: [newNote, ...existingNotes]
  };

  await savePlannerData(token, gistId, updatedPayload);
  return { note: newNote, activeTask, activeGoal };
}

function getTaskScheduleMinutesWidget(task) {
  if (task.sdt && task.sdt.trim()) {
    const timePart = (task.sdt.split(" ")[1] || task.sdt.split("T")[1] || "").trim();
    if (timePart) {
      const p = parseTimeParts(timePart, 10, 0);
      return p.hour * 60 + p.minute;
    }
  }
  if (task.reminder && task.reminder.enabled && task.reminder.time) {
    const p = parseTimeParts(task.reminder.time, 10, 0);
    return p.hour * 60 + p.minute;
  }
  return 24 * 60 + (task.order || 0);
}

function compareQueueTasksWidget(a, b) {
  if (Boolean(a.isEmptyTimeTask) !== Boolean(b.isEmptyTimeTask)) {
    return a.isEmptyTimeTask ? 1 : -1;
  }
  if (a.manualOrderPinned || b.manualOrderPinned) {
    return (a.order || 0) - (b.order || 0);
  }
  const timeDiff = getTaskScheduleMinutesWidget(a) - getTaskScheduleMinutesWidget(b);
  if (timeDiff !== 0) return timeDiff;
  return (a.order || 0) - (b.order || 0);
}

function deriveSummary(payload) {
  const todayStr = formatDateYMD(new Date());
  const dayType = resolveDayType(todayStr, payload.dayClassifications || {});
  const goals = Array.isArray(payload.goals) ? payload.goals : [];
  const allTasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const liveTasks = allTasks.filter(t => !t.isPastSnapshot);

  const completedToday = liveTasks.filter(t =>
    isTaskRepeating(t) ? isTaskCompletedOnDate(t, todayStr) : t.status === "completed"
  );

  const previousTask =
    liveTasks
      .filter(t => (t.status === "completed" || t.status === "skipped") && t.order < 0)
      .sort((a, b) => b.order - a.order)[0] ||
    completedToday.slice(-1)[0] ||
    null;

  const isEligibleToday = t =>
    !isTaskCompletedOnDate(t, todayStr) &&
    !isTaskSkippedOnDate(t, todayStr) &&
    (!isTaskRepeating(t) || isTaskScheduledOnDate(t, todayStr, dayType));

  const activeFocusCandidates = liveTasks.filter(
    t => t.status === "in_progress" && isEligibleToday(t)
  );
  const pendingCandidates = liveTasks
    .filter(t => t.status === "pending" && isEligibleToday(t))
    .sort(compareQueueTasksWidget);

  const realActive = activeFocusCandidates.find(t => !t.isEmptyTimeTask);
  const activeEmpty = activeFocusCandidates.find(t => t.isEmptyTimeTask) || null;
  const realPending = pendingCandidates.find(t => !t.isEmptyTimeTask);
  const emptyFallback = pendingCandidates.find(t => t.isEmptyTimeTask) || null;

  const currentTask = realActive || activeEmpty || realPending || emptyFallback;
  const concurrentFocusTasks = activeFocusCandidates.filter(t => !currentTask || t.id !== currentTask.id);
  const remainingPending = pendingCandidates.filter(t => !currentTask || t.id !== currentTask.id);
  const upNextTask = remainingPending[0] || null;

  const dayEvents = Array.isArray(payload.dayEvents) ? payload.dayEvents : [];
  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
  const autoPushedEvents = dayEvents.filter(e => {
    if (e.isPastSnapshot || !e.autoPush) return false;
    if (!isDateInEffectiveRange(todayStr, e.effectiveFrom, e.effectiveUntil)) return false;
    if (!isEventForDate(e, todayStr, dayType)) return false;
    const evtMins = parseTimeParts(e.time || "00:00", 0, 0);
    return evtMins.hour * 60 + evtMins.minute <= nowMins;
  });

  const todayReminders = liveTasks
    .filter(t => {
      if (t.status === "completed" || t.status === "skipped" || t.status === "archived" || t.status === "inventory") {
        return false;
      }
      if (isTaskCompletedOnDate(t, todayStr) || isTaskSkippedOnDate(t, todayStr)) return false;
      if (t.itemType === "reminder") {
        if (t.repeat && t.repeat !== "none") return isTaskScheduledOnDate(t, todayStr, dayType);
        if (t.reminder && t.reminder.enabled) return isReminderForDate(t.reminder, todayStr, dayType);
        const taskDate = (t.sdt || "").split(" ")[0] || (t.sdt || "").split("T")[0];
        return !taskDate || taskDate === todayStr;
      }
      return isReminderForDate(t.reminder, todayStr, dayType);
    })
    .sort((a, b) => {
      const ta = (a.reminder && a.reminder.time) || "15:45";
      const tb = (b.reminder && b.reminder.time) || "15:45";
      return ta.localeCompare(tb);
    });

  const inventoryTasks = liveTasks
    .filter(t => t.status === "inventory")
    .sort((a, b) => a.order - b.order);

  const inventoryGoalSet = new Set(inventoryTasks.map(t => t.goalId || "__general__"));
  const inventoryTotalHours = (
    inventoryTasks.reduce((sum, t) => sum + Number(t.estimatedDuration || 0), 0) / 60
  ).toFixed(1);

  // Events Ended / Due / Next counts
  const todayEvts = dayEvents.filter(
    e => !e.isPastSnapshot && isEventForDate(e, todayStr, dayType)
  );
  let pastEventsCount = 0;
  let dueEventsCount = 0;
  let nextEventsCount = 0;
  for (const ev of todayEvts) {
    const startParts = parseTimeParts(ev.time || "09:00", 9, 0);
    const startMin = startParts.hour * 60 + startParts.minute;
    const endMin = startMin + Math.max(1, Number(ev.duration || 30));
    if (endMin < nowMins) pastEventsCount += 1;
    else if (nowMins >= startMin && nowMins <= endMin) dueEventsCount += 1;
    else nextEventsCount += 1;
  }

  // Monthly Horizon: Top 3 Regular Goals (excluding Routines, Events, Shadows, Reminders)
  const nowObj = new Date();
  const yr = nowObj.getFullYear();
  const mo = nowObj.getMonth();
  const daysInMo = new Date(yr, mo + 1, 0).getDate();
  const moStr = String(mo + 1).padStart(2, "0");
  const eligibleMonthlyTasks = liveTasks.filter(t => {
    if (t.status === "archived" || t.isEmptyTimeTask) return false;
    if (t.itemType === "routine" || t.itemType === "reminder") return false;
    if (t.reminder && t.reminder.enabled) return false;
    const g = t.goalId ? goals.find(item => item.id === t.goalId) : null;
    if (t.isShadow || (g && g.isShadow)) return false;
    return true;
  });
  const monthlyGoalTotals = new Map();
  for (let d = 1; d <= daysInMo; d++) {
    const dStr = `${yr}-${moStr}-${String(d).padStart(2, "0")}`;
    const dType = resolveDayType(dStr, payload.dayClassifications || {});
    for (const t of eligibleMonthlyTasks) {
      if (isTaskSkippedOnDate(t, dStr)) continue;
      if (!isTaskScheduledOnDate(t, dStr, dType)) continue;
      const mins = Number(t.estimatedDuration || 0);
      if (mins <= 0) continue;
      const key = t.goalId || "__general__";
      const g = t.goalId ? goals.find(item => item.id === t.goalId) : null;
      const label = g && g.name ? String(g.name).split("—")[0].trim() : "General";
      const prev = monthlyGoalTotals.get(key) || { label, minutes: 0, count: 0 };
      prev.minutes += mins;
      prev.count += 1;
      monthlyGoalTotals.set(key, prev);
    }
  }
  const topMonthlyGoals = Array.from(monthlyGoalTotals.values())
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 3);

  const goalNameFor = goalId => {
    const g = goals.find(item => item.id === goalId);
    return g && g.name ? String(g.name).split("—")[0].trim() : "";
  };

  return {
    todayStr,
    goals,
    previousTask,
    currentTask,
    concurrentFocusTasks,
    autoPushedEvents,
    upNextTask,
    queueTasks: remainingPending,
    queueCount: (currentTask ? 1 : 0) + remainingPending.length,
    todayReminders,
    inventoryTasks,
    inventoryGoalCount: inventoryGoalSet.size,
    inventoryTotalHours,
    pastEventsCount,
    dueEventsCount,
    nextEventsCount,
    topMonthlyGoals,
    goalNameFor
  };
}

async function pushInventoryTaskToQueue(token, gistId, taskId) {
  const payload = await fetchPlannerData(token, gistId);
  const todayStr = formatDateYMD(new Date());
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];

  const target = tasks.find(
    t => !t.isPastSnapshot && t.status === "inventory" && (!taskId || t.id === taskId)
  );
  if (!target) {
    return { pushedTask: null, payload };
  }

  const maxOrder = tasks
    .filter(t => !t.isPastSnapshot && !t.isEmptyTimeTask && (t.status === "pending" || t.status === "in_progress"))
    .reduce((m, t) => Math.max(m, t.order || 0), 0);

  const nowIso = new Date().toISOString();
  const sdt = (target.sdt && target.sdt.trim()) || `${todayStr} 10:00`;
  const edt = (target.edt && target.edt.trim()) || computeEndDateTime(sdt, target.estimatedDuration);

  const updatedTasks = tasks.map(t =>
    t.id === target.id
      ? {
          ...t,
          status: "pending",
          order: maxOrder + 1,
          manualOrderPinned: false,
          sdt,
          edt,
          startedAt: nowIso,
          activeLegStartedAt: undefined,
          lastUpdated: nowIso
        }
      : t
  );

  const updatedPayload = {
    ...payload,
    updatedAt: new Date().toISOString(),
    tasks: updatedTasks
  };

  await savePlannerData(token, gistId, updatedPayload);
  return { pushedTask: target, payload: updatedPayload };
}

async function removeManagedRemindersForTask(taskId) {
  try {
    const targetList = await resolveTargetRemindersList();
    const existing = await Reminder.allIncomplete([targetList]);
    for (const rem of existing) {
      const m = String(rem.notes || "").match(SYNC_TAG_REGEX);
      if (m && m[2] === taskId && (m[1] === "task" || m[1] === "task_start" || m[1] === "task_end")) {
        await rem.remove();
      }
    }
  } catch (_) {}
}

async function completeTaskInGist(token, gistId, taskId) {
  const payload = await fetchPlannerData(token, gistId);
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const target = tasks.find(t => !t.isPastSnapshot && (!taskId ? t.status === "in_progress" : t.id === taskId));
  if (!target) return { completedTask: null, payload };

  const now = new Date();
  const dateStr = formatDateYMD(now);
  const timePart = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const completedStamp = `${dateStr} ${timePart}`;
  const nowIso = now.toISOString();
  const existingLegs = Array.isArray(target.timeLegs) ? [...target.timeLegs] : [];
  if (target.activeLegStartedAt) {
    const startMs = new Date(target.activeLegStartedAt).getTime();
    const legMins = Number.isNaN(startMs) ? 0 : Math.max(0, Math.round((now.getTime() - startMs) / 60000));
    existingLegs.push({ start: target.activeLegStartedAt, end: nowIso, minutes: legMins });
  }
  const legsSum = existingLegs.reduce((s, l) => s + (l.minutes || 0), 0);
  let elapsedFromStart = 0;
  if (target.startedAt) {
    const sMs = new Date(target.startedAt).getTime();
    if (!Number.isNaN(sMs)) elapsedFromStart = Math.max(0, Math.round((now.getTime() - sMs) / 60000));
  }
  const loggedDuration =
    legsSum > 0
      ? legsSum
      : elapsedFromStart > 0
      ? elapsedFromStart
      : target.estimatedDuration || (target.reminder && target.reminder.durationMinutes) || 0;
  const repeating = isTaskRepeating(target);

  const updatedTasks = tasks.map(t => {
    if (t.id !== target.id) return t;
    if (t.isEmptyTimeTask) {
      const completionLogs = [
        ...(t.completionLogs || []),
        {
          date: dateStr,
          loggedMinutes: loggedDuration,
          completedAt: completedStamp,
          startedAt: t.startedAt,
          endedAt: nowIso,
          timeLegs: existingLegs.length > 0 ? existingLegs : undefined
        }
      ];
      return {
        ...t,
        status: "pending",
        order: 999999,
        timeLegs: [],
        activeLegStartedAt: undefined,
        startedAt: nowIso,
        endedAt: nowIso,
        completionLogs,
        lastUpdated: nowIso
      };
    }
    if (repeating) {
      const completedDates = Array.from(new Set([...(t.completedDates || []), dateStr]));
      const completionLogs = [
        ...(t.completionLogs || []).filter(l => l.date !== dateStr),
        {
          date: dateStr,
          loggedMinutes: loggedDuration,
          completedAt: completedStamp,
          startedAt: t.startedAt,
          endedAt: nowIso,
          timeLegs: existingLegs.length > 0 ? existingLegs : undefined
        }
      ];
      return {
        ...t,
        status: t.status === "in_progress" ? "pending" : t.status,
        completedDates,
        completionLogs,
        endedAt: nowIso,
        activeLegStartedAt: undefined,
        lastUpdated: nowIso
      };
    }
    return {
      ...t,
      status: "completed",
      loggedTimeMinutes: loggedDuration,
      startedAt: t.startedAt,
      endedAt: nowIso,
      timeLegs: existingLegs.length > 0 ? existingLegs : t.timeLegs,
      activeLegStartedAt: undefined,
      completedAt: completedStamp,
      lastUpdated: nowIso
    };
  });

  const updatedPayload = {
    ...payload,
    updatedAt: nowIso,
    tasks: updatedTasks
  };

  await savePlannerData(token, gistId, updatedPayload);
  await removeManagedRemindersForTask(target.id);
  return { completedTask: target, payload: updatedPayload };
}

async function skipTaskInGist(token, gistId, taskId) {
  const payload = await fetchPlannerData(token, gistId);
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const target = tasks.find(t => !t.isPastSnapshot && t.id === taskId);
  if (!target) return { skippedTask: null, payload };

  const now = new Date();
  const dateStr = formatDateYMD(now);
  const nowIso = now.toISOString();
  const repeating = isTaskRepeating(target);

  const updatedTasks = tasks.map(t => {
    if (t.id !== target.id) return t;
    if (repeating) {
      const skippedDates = Array.from(new Set([...(t.skippedDates || []), dateStr]));
      return {
        ...t,
        status: t.status === "in_progress" ? "pending" : t.status,
        skippedDates,
        lastUpdated: nowIso
      };
    }
    return {
      ...t,
      status: "skipped",
      skippedAt: `${dateStr} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      lastUpdated: nowIso
    };
  });

  const updatedPayload = {
    ...payload,
    updatedAt: nowIso,
    tasks: updatedTasks
  };

  await savePlannerData(token, gistId, updatedPayload);
  await removeManagedRemindersForTask(target.id);
  return { skippedTask: target, payload: updatedPayload };
}

async function returnTaskToQueueInGist(token, gistId, taskId) {
  const payload = await fetchPlannerData(token, gistId);
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const maxOrder = tasks
    .filter(t => !t.isPastSnapshot && !t.isEmptyTimeTask && (t.status === "pending" || t.status === "in_progress"))
    .reduce((m, t) => Math.max(m, t.order || 0), 0);
  const now = new Date();
  const nowIso = now.toISOString();
  let movedTask = null;
  const updatedTasks = tasks.map(t => {
    if (t.id === taskId && !t.isPastSnapshot) {
      movedTask = t;
      const legs = Array.isArray(t.timeLegs) ? [...t.timeLegs] : [];
      if (t.activeLegStartedAt) {
        const sMs = new Date(t.activeLegStartedAt).getTime();
        const mins = Number.isNaN(sMs) ? 0 : Math.max(0, Math.round((now.getTime() - sMs) / 60000));
        legs.push({ start: t.activeLegStartedAt, end: nowIso, minutes: mins });
      }
      return {
        ...t,
        status: "pending",
        order: t.isEmptyTimeTask ? 999999 : maxOrder + 1,
        startedAt: nowIso,
        timeLegs: legs,
        activeLegStartedAt: undefined,
        lastUpdated: nowIso
      };
    }
    return t;
  });
  const updatedPayload = { ...payload, updatedAt: nowIso, tasks: updatedTasks };
  await savePlannerData(token, gistId, updatedPayload);
  return { movedTask, payload: updatedPayload };
}

async function returnTaskToInventoryInGist(token, gistId, taskId) {
  const payload = await fetchPlannerData(token, gistId);
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const nowIso = new Date().toISOString();
  let movedTask = null;
  const updatedTasks = tasks.map(t => {
    if (t.id === taskId && !t.isPastSnapshot) {
      movedTask = t;
      return { ...t, status: "inventory", lastUpdated: nowIso };
    }
    return t;
  });
  const updatedPayload = { ...payload, updatedAt: nowIso, tasks: updatedTasks };
  await savePlannerData(token, gistId, updatedPayload);
  return { movedTask, payload: updatedPayload };
}

async function promoteTaskToFocusInGist(token, gistId, taskId) {
  const payload = await fetchPlannerData(token, gistId);
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const goals = Array.isArray(payload.goals) ? payload.goals : [];
  const targetIdStr = String(taskId || "");
  const target = tasks.find(t => !t.isPastSnapshot && String(t.id) === targetIdStr);
  if (!target) return { promotedTask: null, payload };

  const nowIso = new Date().toISOString();
  const targetGoal = target.goalId ? goals.find(g => g.id === target.goalId) : null;
  const targetIsShadow = Boolean(target.isShadow || (targetGoal && targetGoal.isShadow));

  let promotedEntry = null;
  const restTasks = [];

  for (const t of tasks) {
    if (t.isPastSnapshot) {
      restTasks.push(t);
      continue;
    }
    if (String(t.id) === targetIdStr) {
      promotedEntry = {
        ...t,
        status: "in_progress",
        startedAt: nowIso,
        lastUpdated: nowIso
      };
      continue;
    }
    if (t.status === "in_progress") {
      const tGoal = t.goalId ? goals.find(g => g.id === t.goalId) : null;
      const tIsShadow = Boolean(t.isShadow || (tGoal && tGoal.isShadow));
      if (!targetIsShadow && !tIsShadow) {
        restTasks.push({ ...t, status: "pending", lastUpdated: nowIso });
        continue;
      }
    }
    restTasks.push(t);
  }

  const updatedTasks = promotedEntry ? [promotedEntry, ...restTasks] : restTasks;
  const updatedPayload = { ...payload, updatedAt: nowIso, tasks: updatedTasks };
  await savePlannerData(token, gistId, updatedPayload);
  return { promotedTask: promotedEntry || target, payload: updatedPayload };
}

async function scheduleTaskEndNotification(task) {
  const mins = Math.max(1, Number(task.estimatedDuration || (task.reminder && task.reminder.durationMinutes) || 15));
  const triggerDate = new Date(Date.now() + mins * 60000);
  const n = new Notification();
  n.title = `⏰ Time's Up: ${task.title}`;
  n.body = `Your ${mins}m timer for "${task.title}" has finished. Tap to complete or log.`;
  n.sound = "default";
  n.setTriggerDate(triggerDate);
  n.openURL = buildActionRunUrl("complete", task.id);
  await n.schedule();
  return { mins, triggerDate };
}

function buildActionRunUrl(action, taskId, widgetFamily) {
  const base = URLScheme.forRunningScript();
  const sep = base.includes("?") ? "&" : "?";
  let url = `${base}${sep}action=${encodeURIComponent(action)}`;
  if (taskId) url += `&id=${encodeURIComponent(taskId)}`;
  if (widgetFamily) url += `&fam=${encodeURIComponent(widgetFamily)}`;
  return url;
}

function buildPushRunUrl(taskId, widgetFamily) {
  return buildActionRunUrl("push", taskId, widgetFamily);
}

// ============================================================================
// Widget Renderers (Home Screen & Lock Screen)
// ============================================================================

function buildErrorWidget(message, webAppUrl) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#0f172a");
  w.url = webAppUrl;
  const title = w.addText("Task Manager");
  title.font = Font.boldSystemFont(13);
  title.textColor = new Color("#60a5fa");
  w.addSpacer(4);
  const body = w.addText(message);
  body.font = Font.systemFont(11);
  body.textColor = new Color("#fca5a5");
  return w;
}

function buildLockScreenWidget(summary, family) {
  const w = new ListWidget();
  w.url = URLScheme.forRunningScript();
  const curTitle = summary.currentTask ? summary.currentTask.title : "Queue clear";
  const curDur = summary.currentTask ? `${summary.currentTask.estimatedDuration}m` : "0m";
  const prevTitle = summary.previousTask ? summary.previousTask.title : "None";

  if (family === "accessoryInline") {
    const line = summary.currentTask
      ? `▶ ${curTitle} (${curDur})`
      : `✓ Clear • ${summary.inventoryTasks.length} inv`;
    const txt = w.addText(line);
    txt.font = Font.mediumSystemFont(12);
    return w;
  }

  if (family === "accessoryCircular") {
    const stack = w.addStack();
    stack.layoutVertically();
    stack.centerAlignContent();
    const num = stack.addText(`${summary.queueCount}`);
    num.font = Font.boldSystemFont(18);
    num.centerAlignText();
    const lbl = stack.addText(summary.todayReminders.length > 0 ? `⏰${summary.todayReminders.length}` : "QUEUE");
    lbl.font = Font.semiboldSystemFont(9);
    lbl.centerAlignText();
    return w;
  }

  // accessoryRectangular
  const t1 = w.addText(`▶ ${curTitle} (${curDur})`);
  t1.font = Font.boldSystemFont(12);
  t1.lineLimit = 1;

  const t2 = w.addText(`⏮ ${prevTitle}`);
  t2.font = Font.systemFont(10);
  t2.textOpacity = 0.78;
  t2.lineLimit = 1;

  const t3 = w.addText(`⏰ ${summary.todayReminders.length} rem · 📦 ${summary.inventoryTasks.length} inv`);
  t3.font = Font.mediumMonospacedSystemFont(10);
  t3.textOpacity = 0.85;
  t3.lineLimit = 1;

  return w;
}

function buildHomeWidget(summary, family, webAppUrl) {
  const w = new ListWidget();
  const bg = new LinearGradient();
  bg.colors = [new Color("#0f172a"), new Color("#1e293b")];
  bg.locations = [0, 1];
  w.backgroundGradient = bg;
  w.setPadding(12, 14, 12, 14);
  w.url = webAppUrl;
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);

  const cBlue = new Color("#38bdf8");
  const cMuted = new Color("#94a3b8");
  const cWhite = new Color("#f8fafc");
  const cAmber = new Color("#fbbf24");
  const cGreen = new Color("#4ade80");
  const cIndigo = new Color("#a5b4fc");
  const cCard = new Color("#1e293b", 0.9);
  const cFocusCard = new Color("#1d4ed8", 0.28);

  // Header
  const header = w.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();
  const appLbl = header.addText("GOAL PLANNER");
  appLbl.font = Font.boldMonospacedSystemFont(10);
  appLbl.textColor = cBlue;
  header.addSpacer();
  if (family !== "small") {
    const noteLink = header.addText("📝 Note");
    noteLink.font = Font.boldMonospacedSystemFont(9);
    noteLink.textColor = cAmber;
    noteLink.url = buildActionRunUrl("add_note");
    header.addSpacer(8);
  }
  const countLbl = header.addText(`Q:${summary.queueCount} • INV:${summary.inventoryTasks.length}`);
  countLbl.font = Font.semiboldMonospacedSystemFont(10);
  countLbl.textColor = cMuted;

  w.addSpacer(6);

  if (family === "small") {
    w.url = URLScheme.forRunningScript();
    const prevTxt = w.addText(`⏮ ${summary.previousTask ? summary.previousTask.title : "None"}`);
    prevTxt.font = Font.systemFont(10);
    prevTxt.textColor = cMuted;
    prevTxt.lineLimit = 1;

    w.addSpacer(4);

    const curBox = w.addStack();
    curBox.layoutVertically();
    curBox.backgroundColor = cFocusCard;
    curBox.cornerRadius = 8;
    curBox.setPadding(6, 8, 6, 8);

    const curLbl = curBox.addText("CURRENT");
    curLbl.font = Font.boldMonospacedSystemFont(8);
    curLbl.textColor = cBlue;

    const curTitle = curBox.addText(summary.currentTask ? summary.currentTask.title : "All clear!");
    curTitle.font = Font.boldSystemFont(12);
    curTitle.textColor = cWhite;
    curTitle.lineLimit = 2;

    if (summary.currentTask) {
      const meta = curBox.addText(
        `${formatTime12h(summary.currentTask.sdt)} · ${summary.currentTask.estimatedDuration}m`
      );
      meta.font = Font.mediumMonospacedSystemFont(9);
      meta.textColor = cBlue;
    }

    if (summary.upNextTask) {
      w.addSpacer(3);
      const nextTxt = w.addText(`⏭ ${summary.upNextTask.title}`);
      nextTxt.font = Font.mediumSystemFont(10);
      nextTxt.textColor = cIndigo;
      nextTxt.lineLimit = 1;
    }

    w.addSpacer();
    const foot = w.addText(`⏰ ${summary.todayReminders.length} rem · 📦 ${summary.inventoryTasks.length} inv`);
    foot.font = Font.mediumMonospacedSystemFont(9);
    foot.textColor = cAmber;
    foot.lineLimit = 1;
    return w;
  }

  // Medium or Large
  const isLarge = family === "large" || family === "extraLarge";

  // Previous Task Row
  const prevRow = w.addStack();
  prevRow.layoutHorizontally();
  prevRow.centerAlignContent();
  const prevTag = prevRow.addText("⏮ PREV ");
  prevTag.font = Font.boldMonospacedSystemFont(9);
  prevTag.textColor = cMuted;
  const prevVal = prevRow.addText(summary.previousTask ? summary.previousTask.title : "None yet");
  prevVal.font = Font.mediumSystemFont(11);
  prevVal.textColor = new Color("#cbd5e1");
  prevVal.lineLimit = 1;

  w.addSpacer(4);

  // Current Focus Card
  const focusCard = w.addStack();
  focusCard.layoutVertically();
  focusCard.backgroundColor = cFocusCard;
  focusCard.borderColor = new Color("#38bdf8", 0.5);
  focusCard.borderWidth = 1;
  focusCard.cornerRadius = 10;
  focusCard.setPadding(6, 9, 6, 9);

  const focusTop = focusCard.addStack();
  focusTop.layoutHorizontally();
  focusTop.centerAlignContent();
  const focusTitle = focusTop.addText(
    summary.currentTask ? summary.currentTask.title : "All queued tasks completed!"
  );
  focusTitle.font = Font.boldSystemFont(13);
  focusTitle.textColor = cWhite;
  focusTitle.lineLimit = 1;
  focusTop.addSpacer();
  if (summary.currentTask) {
    const startIso = summary.currentTask.timerStartedAt || summary.currentTask.activeLegStartedAt;
    const deltaSec = startIso ? Math.max(0, Math.floor((Date.now() - new Date(startIso).getTime()) / 1000)) : 0;
    const totalSec = Number(summary.currentTask.accumulatedActiveSeconds || 0) + deltaSec;
    const tm = Math.floor(totalSec / 60);
    const ts = totalSec % 60;
    const timerTxt = totalSec > 0 ? `${tm}:${String(ts).padStart(2, "0")}` : `${summary.currentTask.estimatedDuration}m`;
    const durBadge = focusTop.addText(timerTxt);
    durBadge.font = Font.boldMonospacedSystemFont(10);
    durBadge.textColor = cBlue;
  }

  if (summary.currentTask) {
    focusCard.addSpacer(3);
    const metaRow = focusCard.addStack();
    metaRow.layoutHorizontally();
    metaRow.centerAlignContent();
    const gName = summary.currentTask.goalId ? summary.goalNameFor(summary.currentTask.goalId) : "";
    if (gName) {
      const gTxt = metaRow.addText(gName);
      gTxt.font = Font.mediumSystemFont(10);
      gTxt.textColor = cIndigo;
      gTxt.lineLimit = 1;
      gTxt.minimumScaleFactor = 0.8;
    }
    metaRow.addSpacer();

    const timerBtn = metaRow.addStack();
    timerBtn.backgroundColor = new Color("#78350f", 0.75);
    timerBtn.cornerRadius = 5;
    timerBtn.setPadding(2, 6, 2, 6);
    timerBtn.url = buildActionRunUrl("start_timer", summary.currentTask.id, family);
    const timerLink = timerBtn.addText("⏱ Timer");
    timerLink.font = Font.boldMonospacedSystemFont(9);
    timerLink.textColor = cAmber;
    timerLink.lineLimit = 1;

    metaRow.addSpacer(6);

    const doneBtn = metaRow.addStack();
    doneBtn.backgroundColor = new Color("#14532d", 0.85);
    doneBtn.cornerRadius = 5;
    doneBtn.setPadding(2, 6, 2, 6);
    doneBtn.url = buildActionRunUrl("complete", summary.currentTask.id, family);
    const doneLink = doneBtn.addText(isLarge ? "✓ Complete" : "✓ Done");
    doneLink.font = Font.boldMonospacedSystemFont(9);
    doneLink.textColor = cGreen;
    doneLink.lineLimit = 1;
  }

  // Master View compact summary strip: Events (Ended | Due | Next) + Inventory (G | T | H)
  w.addSpacer(4);
  const evRow = w.addStack();
  evRow.layoutHorizontally();
  evRow.centerAlignContent();
  const evEnded = evRow.addText(`END:${summary.pastEventsCount}`);
  evEnded.font = Font.boldMonospacedSystemFont(9);
  evEnded.textColor = cMuted;
  evRow.addSpacer(8);
  const evDue = evRow.addText(`DUE:${summary.dueEventsCount}`);
  evDue.font = Font.boldMonospacedSystemFont(9);
  evDue.textColor = cAmber;
  evRow.addSpacer(8);
  const evNext = evRow.addText(`NEXT:${summary.nextEventsCount}`);
  evNext.font = Font.boldMonospacedSystemFont(9);
  evNext.textColor = cGreen;
  evRow.addSpacer();
  const invSum = evRow.addText(`${summary.inventoryGoalCount}G·${summary.inventoryTasks.length}T·${summary.inventoryTotalHours}h`);
  invSum.font = Font.boldMonospacedSystemFont(9);
  invSum.textColor = cIndigo;

  if (isLarge && Array.isArray(summary.topMonthlyGoals) && summary.topMonthlyGoals.length > 0) {
    w.addSpacer(4);
    const mhBox = w.addStack();
    mhBox.layoutVertically();
    mhBox.backgroundColor = cCard;
    mhBox.cornerRadius = 8;
    mhBox.setPadding(5, 8, 5, 8);
    summary.topMonthlyGoals.forEach((mg, i) => {
      const mRow = mhBox.addStack();
      mRow.layoutHorizontally();
      const mTitle = mRow.addText(`#${i + 1} ${mg.label}`);
      mTitle.font = Font.mediumSystemFont(9);
      mTitle.textColor = cWhite;
      mTitle.lineLimit = 1;
      mRow.addSpacer();
      const mVal = mRow.addText(`${mg.count}  ${(mg.minutes / 60).toFixed(1)}h`);
      mVal.font = Font.boldMonospacedSystemFont(9);
      mVal.textColor = cBlue;
    });
  }

  // Simultaneous Shadow / Auto-Push Focus items (light grey)
  const simCount = (summary.concurrentFocusTasks ? summary.concurrentFocusTasks.length : 0) + (summary.autoPushedEvents ? summary.autoPushedEvents.length : 0);
  if (simCount > 0) {
    focusCard.addSpacer(2);
    const simParts = [
      ...(summary.concurrentFocusTasks || []).map(t => `${t.title}`),
      ...(summary.autoPushedEvents || []).map(e => `📅 ${e.title}`)
    ];
    const simTxt = focusCard.addText(simParts.join(" · "));
    simTxt.font = Font.mediumSystemFont(10);
    simTxt.textColor = new Color("#94a3b8");
    simTxt.lineLimit = 1;
  }

  // Queue View (Medium: compact Next-in-Queue strip + Focus pill; Large: full Queue card)
  const queueList = Array.isArray(summary.queueTasks) ? summary.queueTasks : [];
  if (isLarge) {
    w.addSpacer(6);
    const qBox = w.addStack();
    qBox.layoutVertically();
    qBox.backgroundColor = cCard;
    qBox.cornerRadius = 8;
    qBox.setPadding(6, 8, 6, 8);

    const qHdr = qBox.addText(`📋 NEXT IN QUEUE (${queueList.length})`);
    qHdr.font = Font.boldMonospacedSystemFont(9);
    qHdr.textColor = cBlue;
    qBox.addSpacer(3);

    if (queueList.length === 0) {
      const emptyQ = qBox.addText("No more tasks in queue — push from Inventory below");
      emptyQ.font = Font.systemFont(10);
      emptyQ.textColor = cMuted;
    } else {
      for (const [idx, qt] of queueList.slice(0, 4).entries()) {
        const qRow = qBox.addStack();
        qRow.layoutHorizontally();
        qRow.centerAlignContent();

        const qTitle = qRow.addText(`${idx + 1}. ${qt.title}`);
        qTitle.font = Font.mediumSystemFont(10);
        qTitle.textColor = cWhite;
        qTitle.lineLimit = 1;
        qTitle.minimumScaleFactor = 0.85;

        qRow.addSpacer(4);
        const qMeta = qRow.addText(`${qt.estimatedDuration}m`);
        qMeta.font = Font.mediumMonospacedSystemFont(9);
        qMeta.textColor = cMuted;

        qRow.addSpacer(6);
        const focusPill = qRow.addStack();
        focusPill.backgroundColor = new Color("#1e3a8a", 0.95);
        focusPill.cornerRadius = 5;
        focusPill.setPadding(3, 8, 3, 8);
        focusPill.url = buildActionRunUrl("focus", qt.id, family);
        const focusTxt = focusPill.addText("▶ Focus");
        focusTxt.font = Font.boldMonospacedSystemFont(8);
        focusTxt.textColor = cBlue;
        focusTxt.lineLimit = 1;

        qBox.addSpacer(2);
      }
      if (queueList.length > 4) {
        const moreQ = qBox.addText(`+${queueList.length - 4} more in queue`);
        moreQ.font = Font.systemFont(9);
        moreQ.textColor = cMuted;
      }
    }
    w.addSpacer(6);
  } else {
    w.addSpacer(4);
    const qStrip = w.addStack();
    qStrip.layoutHorizontally();
    qStrip.centerAlignContent();
    const qLbl = qStrip.addText(`⏭ Q(${queueList.length}) `);
    qLbl.font = Font.boldMonospacedSystemFont(9);
    qLbl.textColor = cBlue;
    const qSummary =
      queueList.length === 0
        ? "Empty"
        : queueList
            .slice(0, 2)
            .map((qt, idx) => `${idx + 1}. ${qt.title} (${qt.estimatedDuration}m)`)
            .join(" · ");
    const qTxt = qStrip.addText(qSummary);
    qTxt.font = Font.mediumSystemFont(10);
    qTxt.textColor = queueList.length === 0 ? cMuted : cWhite;
    qTxt.lineLimit = 1;
    qTxt.minimumScaleFactor = 0.85;
    qStrip.addSpacer(4);
    if (queueList.length > 0) {
      const mFocusPill = qStrip.addStack();
      mFocusPill.backgroundColor = new Color("#1e3a8a", 0.95);
      mFocusPill.cornerRadius = 4;
      mFocusPill.setPadding(2, 6, 2, 6);
      mFocusPill.url = buildActionRunUrl("focus", queueList[0].id, family);
      const mFocusTxt = mFocusPill.addText("▶ Focus");
      mFocusTxt.font = Font.boldMonospacedSystemFont(8);
      mFocusTxt.textColor = cBlue;
      mFocusTxt.lineLimit = 1;
    }
    w.addSpacer(5);
  }

  // Bottom section: Reminders + Inventory (side-by-side on medium, stacked on large)
  const container = w.addStack();
  if (isLarge) {
    container.layoutVertically();
  } else {
    container.layoutHorizontally();
  }

  // Reminders Column / Block
  const remBox = container.addStack();
  remBox.layoutVertically();
  remBox.backgroundColor = cCard;
  remBox.cornerRadius = 8;
  remBox.setPadding(6, 8, 6, 8);

  const remHdr = remBox.addText(`⏰ REMINDERS (${summary.todayReminders.length})`);
  remHdr.font = Font.boldMonospacedSystemFont(9);
  remHdr.textColor = cAmber;
  remBox.addSpacer(3);

  const remLimit = isLarge ? 3 : 2;
  if (summary.todayReminders.length === 0) {
    const emptyR = remBox.addText("No reminders today");
    emptyR.font = Font.systemFont(10);
    emptyR.textColor = cMuted;
  } else {
    for (const r of summary.todayReminders.slice(0, remLimit)) {
      const rTime = formatTime12h((r.reminder && r.reminder.time) || "15:45");
      const rDur = (r.reminder && r.reminder.durationMinutes) || r.estimatedDuration || 0;
      const line = remBox.addText(`${rTime} ${r.title}${rDur > 0 ? ` (${rDur}m)` : ""}`);
      line.font = Font.systemFont(10);
      line.textColor = cWhite;
      line.lineLimit = 1;
      remBox.addSpacer(2);
    }
  }

  container.addSpacer(isLarge ? 7 : 8);

  // Inventory Column / Block (Tappable rows to Push to Queue!)
  const invBox = container.addStack();
  invBox.layoutVertically();
  invBox.backgroundColor = cCard;
  invBox.cornerRadius = 8;
  invBox.setPadding(6, 8, 6, 8);

  const invHdr = invBox.addText(`📦 INVENTORY (${summary.inventoryTasks.length}) · TAP TO PUSH`);
  invHdr.font = Font.boldMonospacedSystemFont(9);
  invHdr.textColor = cIndigo;
  invBox.addSpacer(3);

  const invLimit = isLarge ? 4 : 2;
  if (summary.inventoryTasks.length === 0) {
    const emptyI = invBox.addText("Inventory empty");
    emptyI.font = Font.systemFont(10);
    emptyI.textColor = cMuted;
  } else {
    // Show ONLY top 1 inventory task per Goal/category; once pushed, the next one appears automatically
    const invGroups = new Map();
    for (const inv of summary.inventoryTasks) {
      const gKey = inv.goalId || "__general__";
      if (!invGroups.has(gKey)) invGroups.set(gKey, inv);
    }

    const picked = Array.from(invGroups.entries())
      .slice(0, isLarge ? 5 : 3)
      .map(([gKey, task]) => ({
        task,
        gLabel: gKey === "__general__" ? "Gen" : (summary.goalNameFor(gKey) || "Goal").slice(0, 10)
      }));

    for (const { task: inv, gLabel } of picked) {
      const row = invBox.addStack();
      row.layoutHorizontally();
      row.centerAlignContent();

      const titleTxt = row.addText(`[${gLabel}] ${inv.title}`);
      titleTxt.font = Font.mediumSystemFont(10);
      titleTxt.textColor = cWhite;
      titleTxt.lineLimit = 1;
      titleTxt.minimumScaleFactor = 0.85;

      row.addSpacer(4);
      const pushPill = row.addStack();
      pushPill.backgroundColor = new Color("#312e81", 0.9);
      pushPill.cornerRadius = 4;
      pushPill.setPadding(2, 6, 2, 6);
      pushPill.url = buildPushRunUrl(inv.id, family);
      const pushTxt = pushPill.addText(isLarge ? `↗ Push (${inv.estimatedDuration}m)` : "↗ Push");
      pushTxt.font = Font.boldMonospacedSystemFont(8);
      pushTxt.textColor = cIndigo;
      pushTxt.lineLimit = 1;

      invBox.addSpacer(2);
    }
  }

  return w;
}

// ============================================================================
// In-App Interactive View (when opened in Scriptable / tapped from Lock Screen)
// ============================================================================

async function presentInteractiveApp(token, gistId, webAppUrl) {
  let payload = await fetchPlannerData(token, gistId);
  const table = new UITable();
  table.showSeparators = true;

  const populateTable = () => {
    table.removeAllRows();
    const summary = deriveSummary(payload);

    const addHeader = (text, bgHex = "#1e293b") => {
      const r = new UITableRow();
      r.isHeader = true;
      r.backgroundColor = new Color(bgHex);
      const cell = r.addText(text);
      cell.titleColor = Color.white();
      cell.titleFont = Font.boldSystemFont(13);
      table.addRow(r);
    };

    // Focus & Previous
    // Apple Reminders Sync & Quick Note (Top for fast 1-tap access)
    addHeader("APPLE REMINDERS SYNC & QUICK NOTE", "#065f46");

    const syncDayRow = new UITableRow();
    syncDayRow.dismissOnSelect = false;
    syncDayRow.addText("⏰ Sync Today → Apple Reminders");
    syncDayRow.onSelect = async () => {
      try {
        payload = await fetchPlannerData(token, gistId);
        const res = await syncScheduleToAppleReminders(payload, "day");
        const ok = new Alert();
        ok.title = "Today Synced to Reminders";
        ok.message = `List: "${res.listTitle}"\nRange: ${res.startDateStr}\nCreated: ${res.created} · Updated: ${res.updated} · Removed: ${res.removed} (Total: ${res.total})`;
        ok.addAction("OK");
        await ok.presentAlert();
      } catch (err) {
        const errAlert = new Alert();
        errAlert.title = "Reminders Sync Failed";
        errAlert.message = String(err.message || err);
        errAlert.addAction("OK");
        await errAlert.presentAlert();
      }
    };
    table.addRow(syncDayRow);

    const syncMonthRow = new UITableRow();
    syncMonthRow.dismissOnSelect = false;
    syncMonthRow.addText("🗓 Sync This Month → Apple Reminders");
    syncMonthRow.onSelect = async () => {
      try {
        payload = await fetchPlannerData(token, gistId);
        const res = await syncScheduleToAppleReminders(payload, "month");
        const ok = new Alert();
        ok.title = "Month Synced to Reminders";
        ok.message = `List: "${res.listTitle}"\nRange: ${res.startDateStr} → ${res.endDateStr}\nCreated: ${res.created} · Updated: ${res.updated} · Removed: ${res.removed} (Total: ${res.total})`;
        ok.addAction("OK");
        await ok.presentAlert();
      } catch (err) {
        const errAlert = new Alert();
        errAlert.title = "Reminders Sync Failed";
        errAlert.message = String(err.message || err);
        errAlert.addAction("OK");
        await errAlert.presentAlert();
      }
    };
    table.addRow(syncMonthRow);

    const addNoteRow = new UITableRow();
    addNoteRow.dismissOnSelect = false;
    addNoteRow.addText("📝 Add Note (Auto-tags Active Task & Goal)");
    addNoteRow.onSelect = async () => {
      const prompt = new Alert();
      prompt.title = "Add Note";
      prompt.message = "Attaches current date/time, active Task & Goal automatically.";
      prompt.addTextField("Write note...", "");
      prompt.addAction("Save Note");
      prompt.addCancelAction("Cancel");
      const choice = await prompt.presentAlert();
      if (choice === -1) return;
      const text = (prompt.textFieldValue(0) || "").trim();
      if (!text) return;
      try {
        const res = await addNoteToActiveTaskFromIphone(token, gistId, text);
        const ok = new Alert();
        ok.title = "Note Saved";
        ok.message = res.activeTask
          ? `Saved under "${res.activeTask.title}"`
          : "Saved as General Note";
        ok.addAction("OK");
        await ok.presentAlert();
      } catch (err) {
        const errAlert = new Alert();
        errAlert.title = "Save Note Failed";
        errAlert.message = String(err.message || err);
        errAlert.addAction("OK");
        await errAlert.presentAlert();
      }
    };
    table.addRow(addNoteRow);

    addHeader(`TODAY (${summary.todayStr}) — FOCUS`, "#0f172a");

    const curRow = new UITableRow();
    curRow.height = 58;
    curRow.addText(
      `★ Current: ${summary.currentTask ? summary.currentTask.title : "All clear"}`,
      summary.currentTask
        ? `${formatTime12h(summary.currentTask.sdt)} · ${summary.currentTask.estimatedDuration}m`
        : "Queue is empty"
    );
    if (summary.currentTask) {
      const doneBtn = curRow.addButton("✓ Done");
      doneBtn.onTap = async () => {
        const res = await completeTaskInGist(token, gistId, summary.currentTask.id);
        payload = res.payload;
        populateTable();
        table.reload();
        const ok = new Alert();
        ok.title = "Task Completed";
        ok.message = `"${summary.currentTask.title}" marked complete & synced.`;
        ok.addAction("OK");
        await ok.presentAlert();
      };
      const timerBtn = curRow.addButton("⏱ Timer");
      timerBtn.onTap = async () => {
        const res = await scheduleTaskEndNotification(summary.currentTask);
        const ok = new Alert();
        ok.title = "Timer Started";
        ok.message = `Notification scheduled in ${res.mins}m for "${summary.currentTask.title}".`;
        ok.addAction("OK");
        await ok.presentAlert();
      };
      const skipBtn = curRow.addButton("Skip");
      skipBtn.onTap = async () => {
        const res = await skipTaskInGist(token, gistId, summary.currentTask.id);
        payload = res.payload;
        populateTable();
        table.reload();
      };
      const queueBtn = curRow.addButton("↩ Queue");
      queueBtn.onTap = async () => {
        const res = await returnTaskToQueueInGist(token, gistId, summary.currentTask.id);
        payload = res.payload;
        populateTable();
        table.reload();
      };
      const invBtn = curRow.addButton("📦 Inv");
      invBtn.onTap = async () => {
        const res = await returnTaskToInventoryInGist(token, gistId, summary.currentTask.id);
        payload = res.payload;
        populateTable();
        table.reload();
      };
    }
    table.addRow(curRow);

    // Simultaneous Focus Tasks (Shadow / Concurrent)
    for (const ct of summary.concurrentFocusTasks || []) {
      const ctRow = new UITableRow();
      ctRow.height = 52;
      ctRow.addText(
        `⚡ ${ct.isShadow ? "[Shadow] " : ""}${ct.title}`,
        `${formatTime12h(ct.sdt)} · ${ct.estimatedDuration}m`
      );
      const ctDoneBtn = ctRow.addButton("✓ Done");
      ctDoneBtn.onTap = async () => {
        const res = await completeTaskInGist(token, gistId, ct.id);
        payload = res.payload;
        populateTable();
        table.reload();
      };
      const ctQueueBtn = ctRow.addButton("↩ Queue");
      ctQueueBtn.onTap = async () => {
        const res = await returnTaskToQueueInGist(token, gistId, ct.id);
        payload = res.payload;
        populateTable();
        table.reload();
      };
      const ctInvBtn = ctRow.addButton("📦 Inv");
      ctInvBtn.onTap = async () => {
        const res = await returnTaskToInventoryInGist(token, gistId, ct.id);
        payload = res.payload;
        populateTable();
        table.reload();
      };
      table.addRow(ctRow);
    }

    const prevRow = new UITableRow();
    prevRow.height = 46;
    prevRow.addText(
      `⏮ Previous: ${summary.previousTask ? summary.previousTask.title : "None recorded"}`
    );
    table.addRow(prevRow);

    // Next in Queue
    const queueList = Array.isArray(summary.queueTasks) ? summary.queueTasks : [];
    addHeader(`📋 NEXT IN QUEUE (${queueList.length})`, "#1e3a8a");
    if (queueList.length === 0) {
      const r = new UITableRow();
      r.addText("Queue is empty.");
      table.addRow(r);
    } else {
      for (const [idx, qt] of queueList.entries()) {
        const r = new UITableRow();
        r.height = 52;
        const gLabel = qt.goalId ? summary.goalNameFor(qt.goalId) : "";
        r.addText(
          `${idx + 1}. ${qt.title}`,
          `${formatTime12h(qt.sdt)} · ${qt.estimatedDuration}m${gLabel ? ` · ${gLabel}` : ""}`
        );
        const focusBtn = r.addButton("▶ Focus");
        focusBtn.onTap = async () => {
          const res = await promoteTaskToFocusInGist(token, gistId, qt.id);
          payload = res.payload;
          populateTable();
          table.reload();
        };
        const doneBtn = r.addButton("✓ Done");
        doneBtn.onTap = async () => {
          const res = await completeTaskInGist(token, gistId, qt.id);
          payload = res.payload;
          populateTable();
          table.reload();
        };
        const invBtn = r.addButton("📦 Inv");
        invBtn.onTap = async () => {
          const res = await returnTaskToInventoryInGist(token, gistId, qt.id);
          payload = res.payload;
          populateTable();
          table.reload();
        };
        table.addRow(r);
      }
    }

    // Reminders
    addHeader(`⏰ TODAY'S REMINDERS (${summary.todayReminders.length})`, "#78350f");
    if (summary.todayReminders.length === 0) {
      const r = new UITableRow();
      r.addText("No active reminders today.");
      table.addRow(r);
    } else {
      for (const rem of summary.todayReminders) {
        const r = new UITableRow();
        const rTime = formatTime12h((rem.reminder && rem.reminder.time) || "15:45");
        const rDur = (rem.reminder && rem.reminder.durationMinutes) || rem.estimatedDuration || 0;
        r.addText(rem.title, `${rTime}${rDur > 0 ? ` · ${rDur}m` : ""}`);
        table.addRow(r);
      }
    }

    // Inventory Grouped by Goal with Push to Queue
    addHeader(`📦 TASK INVENTORY (${summary.inventoryTasks.length}) — GROUPED BY GOAL`, "#312e81");
    if (summary.inventoryTasks.length === 0) {
      const r = new UITableRow();
      r.addText("Inventory is empty.");
      table.addRow(r);
    } else {
      const groupedInv = new Map();
      for (const inv of summary.inventoryTasks) {
        const gKey = inv.goalId || "__general__";
        if (!groupedInv.has(gKey)) groupedInv.set(gKey, []);
        groupedInv.get(gKey).push(inv);
      }

      for (const [gKey, items] of groupedInv.entries()) {
        const gTitle = gKey === "__general__" ? "General / Unassigned" : summary.goalNameFor(gKey) || gKey;
        const grpRow = new UITableRow();
        grpRow.isHeader = true;
        grpRow.height = 30;
        grpRow.backgroundColor = new Color("#1e1b4b");
        const grpTxt = grpRow.addText(`🎯 ${gTitle} (Next 1 of ${items.length})`);
        grpTxt.titleColor = new Color("#c7d2fe");
        grpTxt.titleFont = Font.boldSystemFont(12);
        table.addRow(grpRow);

        const inv = items[0];
        if (inv) {
          const r = new UITableRow();
          r.height = 50;
          r.addText(inv.title, `${inv.estimatedDuration}m${items.length > 1 ? ` · +${items.length - 1} more in inventory` : ""}`);
          const pushBtn = r.addButton("Push → Queue");
          pushBtn.onTap = async () => {
            const res = await pushInventoryTaskToQueue(token, gistId, inv.id);
            payload = res.payload;
            populateTable();
            table.reload();
            const ok = new Alert();
            ok.title = "Pushed to Queue";
            ok.message = `"${inv.title}" moved to Next in Queue.`;
            ok.addAction("OK");
            await ok.presentAlert();
          };
          table.addRow(r);
        }
      }
    }

    // Actions Row
    addHeader("ACTIONS", "#334155");

    const refreshRow = new UITableRow();
    refreshRow.dismissOnSelect = false;
    refreshRow.addText("↻ Refresh from Secret Gist");
    refreshRow.onSelect = async () => {
      payload = await fetchPlannerData(token, gistId);
      populateTable();
      table.reload();
    };
    table.addRow(refreshRow);

    const openWebRow = new UITableRow();
    openWebRow.dismissOnSelect = false;
    openWebRow.addText("↗ Open Web App (GitHub Pages)");
    openWebRow.onSelect = () => Safari.open(webAppUrl);
    table.addRow(openWebRow);

    const openTailscaleRow = new UITableRow();
    openTailscaleRow.dismissOnSelect = false;
    openTailscaleRow.addText(`↗ Open Tailscale Fallback (${DEFAULT_CONFIG.tailscaleIp})`);
    openTailscaleRow.onSelect = () =>
      Safari.open(`http://${DEFAULT_CONFIG.tailscaleIp}:${DEFAULT_CONFIG.tailscalePort}`);
    table.addRow(openTailscaleRow);

    const reconfigRow = new UITableRow();
    reconfigRow.dismissOnSelect = false;
    reconfigRow.addText("⚙ Update GitHub Token / Gist ID");
    reconfigRow.onSelect = async () => {
      const updated = await promptForCredentials(true);
      token = updated.token;
      gistId = updated.gistId;
      payload = await fetchPlannerData(token, gistId);
      populateTable();
      table.reload();
    };
    table.addRow(reconfigRow);
  };

  populateTable();
  await table.present(true);
}

// ============================================================================
// Entrypoint
// ============================================================================

async function main() {
  let { token, gistId, webAppUrl } = getStoredConfig();

  if (!config.runsInWidget && (!token || !gistId)) {
    const prompted = await promptForCredentials(true);
    token = prompted.token;
    gistId = prompted.gistId;
  }

  if (!token || !gistId) {
    const errW = buildErrorWidget("Configure GitHub Token & Gist ID inside Scriptable.", webAppUrl);
    Script.setWidget(errW);
    if (!config.runsInWidget) {
      await errW.presentMedium();
    }
    Script.complete();
    return;
  }

  // Handle Shortcuts parameter or widget URL (?action=push|sync_day|sync_month|add_note)
  const rawShortcutStr =
    typeof args.shortcutParameter === "string" ? args.shortcutParameter.trim() : "";
  const shortcutParam =
    rawShortcutStr
      ? rawShortcutStr.toLowerCase()
      : args.shortcutParameter && typeof args.shortcutParameter === "object"
      ? String(args.shortcutParameter.action || "").trim().toLowerCase()
      : "";
  const rawAction = String(
    (args.queryParameters && args.queryParameters.action) || shortcutParam || ""
  )
    .trim()
    .toLowerCase();
  const targetTaskId = args.queryParameters && args.queryParameters.id;

  if (rawAction === "add_note" || rawAction.startsWith("add_note:") || rawAction.startsWith("note:")) {
    let noteText = "";
    if (args.queryParameters && args.queryParameters.text) {
      noteText = String(args.queryParameters.text);
    } else if (args.shortcutParameter && typeof args.shortcutParameter === "object" && args.shortcutParameter.text) {
      noteText = String(args.shortcutParameter.text);
    } else if (rawShortcutStr.includes(":")) {
      noteText = rawShortcutStr.slice(rawShortcutStr.indexOf(":") + 1);
    }

    if (!noteText.trim() && !config.runsInWidget) {
      const prompt = new Alert();
      prompt.title = "Add Note (Active Task)";
      prompt.message = "Attaches date/time, active Task & Goal automatically.";
      prompt.addTextField("Write note...", "");
      prompt.addAction("Save Note");
      prompt.addCancelAction("Cancel");
      const choice = await prompt.presentAlert();
      if (choice !== -1) {
        noteText = prompt.textFieldValue(0) || "";
      }
    }

    try {
      const res = await addNoteToActiveTaskFromIphone(token, gistId, noteText);
      const msg = res.activeTask
        ? `Saved note under "${res.activeTask.title}"`
        : "Saved general note";
      if (config.runsInSiri || args.shortcutParameter) {
        Script.setShortcutOutput(msg);
      } else if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = "Note Saved";
        alert.message = msg;
        alert.addAction("OK");
        await alert.presentAlert();
      }
    } catch (err) {
      const errMsg = String(err.message || err);
      if (config.runsInSiri || args.shortcutParameter) {
        Script.setShortcutOutput(`Note failed: ${errMsg}`);
      } else if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = "Save Note Failed";
        alert.message = errMsg;
        alert.addAction("OK");
        await alert.presentAlert();
      }
    }
    Script.complete();
    return;
  }

  if (
    rawAction === "sync_day" ||
    rawAction === "sync:day" ||
    rawAction === "sync_month" ||
    rawAction === "sync:month" ||
    rawAction === "sync_week" ||
    rawAction === "sync:week"
  ) {
    const mode = rawAction.includes("month")
      ? "month"
      : rawAction.includes("week")
      ? "week"
      : "day";
    try {
      const payload = await fetchPlannerData(token, gistId);
      const res = await syncScheduleToAppleReminders(payload, mode);
      const msg = `Synced ${res.mode} (${res.startDateStr}..${res.endDateStr}) to "${res.listTitle}": +${res.created} / ~${res.updated} / -${res.removed} (total ${res.total})`;
      if (config.runsInSiri || args.shortcutParameter) {
        Script.setShortcutOutput(msg);
      } else if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = "Apple Reminders Synced";
        alert.message = msg;
        alert.addAction("OK");
        await alert.presentAlert();
      }
    } catch (err) {
      const errMsg = String(err.message || err);
      if (config.runsInSiri || args.shortcutParameter) {
        Script.setShortcutOutput(`Sync failed: ${errMsg}`);
      } else if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = "Reminders Sync Failed";
        alert.message = errMsg;
        alert.addAction("OK");
        await alert.presentAlert();
      }
    }
    Script.complete();
    return;
  }

  const targetWidgetFamily =
    (args.queryParameters && args.queryParameters.fam) || config.widgetFamily || "medium";

  if (rawAction === "complete") {
    try {
      const { completedTask, payload } = await completeTaskInGist(token, gistId, targetTaskId);
      const summary = deriveSummary(payload);
      Script.setWidget(buildHomeWidget(summary, targetWidgetFamily, webAppUrl));
      if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = completedTask ? "Task Completed" : "Not Found";
        alert.message = completedTask
          ? `"${completedTask.title}" marked complete & Apple Reminder cleared.`
          : "No active task found to complete.";
        alert.addAction("OK");
        await alert.presentAlert();
      }
    } catch (err) {
      if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = "Complete Failed";
        alert.message = String(err.message || err);
        alert.addAction("OK");
        await alert.presentAlert();
      }
    }
    Script.complete();
    return;
  }

  if (rawAction === "skip" && targetTaskId) {
    try {
      const { skippedTask, payload } = await skipTaskInGist(token, gistId, targetTaskId);
      const summary = deriveSummary(payload);
      Script.setWidget(buildHomeWidget(summary, targetWidgetFamily, webAppUrl));
      if (!config.runsInWidget && skippedTask) {
        const alert = new Alert();
        alert.title = "Task Skipped";
        alert.message = `"${skippedTask.title}" skipped.`;
        alert.addAction("OK");
        await alert.presentAlert();
      }
    } catch (_) {}
    Script.complete();
    return;
  }

  if (rawAction === "start_timer") {
    try {
      const payload = await fetchPlannerData(token, gistId);
      const summary = deriveSummary(payload);
      const task = (targetTaskId && (payload.tasks || []).find(t => String(t.id) === String(targetTaskId))) || summary.currentTask;
      if (task) {
        const res = await scheduleTaskEndNotification(task);
        if (!config.runsInWidget) {
          const alert = new Alert();
          alert.title = "Timer Started";
          alert.message = `End-of-task alert scheduled in ${res.mins}m for "${task.title}".`;
          alert.addAction("OK");
          await alert.presentAlert();
        }
      }
    } catch (err) {
      if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = "Timer Failed";
        alert.message = String(err.message || err);
        alert.addAction("OK");
        await alert.presentAlert();
      }
    }
    Script.complete();
    return;
  }

  if (rawAction === "focus") {
    try {
      const { promotedTask, payload } = await promoteTaskToFocusInGist(token, gistId, targetTaskId);
      const summary = deriveSummary(payload);
      Script.setWidget(buildHomeWidget(summary, targetWidgetFamily, webAppUrl));
      if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = promotedTask ? "Moved to Current Focus" : "Task Not Found";
        alert.message = promotedTask
          ? `"${promotedTask.title}" is now active in Current Focus.`
          : "Could not find that queued task in Gist.";
        alert.addAction("OK");
        await alert.presentAlert();
      }
    } catch (err) {
      if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = "Focus Failed";
        alert.message = String(err.message || err);
        alert.addAction("OK");
        await alert.presentAlert();
      }
    }
    Script.complete();
    return;
  }

  if (rawAction === "push") {
    try {
      const { pushedTask, payload } = await pushInventoryTaskToQueue(token, gistId, targetTaskId);
      const summary = deriveSummary(payload);
      const updatedWidget = buildHomeWidget(summary, targetWidgetFamily, webAppUrl);
      Script.setWidget(updatedWidget);

      if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = pushedTask ? "Pushed to Queue" : "Not Found";
        alert.message = pushedTask
          ? `"${pushedTask.title}" (${pushedTask.estimatedDuration}m) added to Next in Queue.`
          : "That inventory task was already pushed or removed.";
        alert.addAction("OK");
        await alert.presentAlert();
      }
    } catch (err) {
      if (!config.runsInWidget) {
        const alert = new Alert();
        alert.title = "Push Failed";
        alert.message = String(err.message || err);
        alert.addAction("OK");
        await alert.presentAlert();
      }
    }
    Script.complete();
    return;
  }

  // Render Widget or Interactive UI
  try {
    const payload = await fetchPlannerData(token, gistId);
    const summary = deriveSummary(payload);

    if (config.runsInAccessoryWidget) {
      const w = buildLockScreenWidget(summary, config.widgetFamily);
      Script.setWidget(w);
    } else if (config.runsInWidget) {
      const w = buildHomeWidget(summary, config.widgetFamily || "medium", webAppUrl);
      Script.setWidget(w);
    } else {
      await presentInteractiveApp(token, gistId, webAppUrl);
      const latest = deriveSummary(await fetchPlannerData(token, gistId));
      Script.setWidget(buildHomeWidget(latest, "medium", webAppUrl));
    }
  } catch (err) {
    const errW = buildErrorWidget(String(err.message || err), webAppUrl);
    Script.setWidget(errW);
    if (!config.runsInWidget) {
      const alert = new Alert();
      alert.title = "Sync Error";
      alert.message = String(err.message || err);
      alert.addAction("OK");
      await alert.presentAlert();
    }
  }

  Script.complete();
}

await main();
