import Foundation
#if canImport(WidgetKit)
import WidgetKit
#endif

/// Direct GitHub Gist client shared by the Widget Extension and AppIntents.
/// Works 100% independently of App Groups (so widgets stay live even on Sideloadly free Apple IDs).
public enum GistClient {
    private static let isoFormatter: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    private static let isoFallback = ISO8601DateFormatter()

    private static func parseIso(_ raw: String?) -> Date? {
        guard let raw = raw, !raw.isEmpty else { return nil }
        return isoFormatter.date(from: raw) ?? isoFallback.date(from: raw)
    }

    private static func todayStr(_ date: Date = Date()) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    private static func timeHHmm(_ date: Date = Date()) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.dateFormat = "HH:mm"
        return f.string(from: date)
    }

    private static func parseTimeMinutes(_ raw: String?) -> Int {
        guard let raw = raw, !raw.isEmpty else { return 9999 }
        let cleaned = raw.contains(" ") ? String(raw.split(separator: " ").last ?? "") : (raw.contains("T") ? String(raw.split(separator: "T").last ?? "") : raw)
        let parts = cleaned.split(separator: ":")
        guard parts.count >= 2, let h = Int(parts[0]), let m = Int(parts[1]) else { return 9999 }
        return h * 60 + m
    }

    private static func isDateMatch(dateStr: String, dayType: String, itemDate: String?, repeatRule: String?, dayTypeTag: String?) -> Bool {
        let tag = (dayTypeTag ?? "both").lowercased()
        if tag == "workday" && dayType == "holiday" { return false }
        if tag == "holiday" && dayType != "holiday" { return false }

        let rep = (repeatRule ?? "none").lowercased()
        if rep == "daily" { return true }
        if rep == "weekday" { return dayType != "holiday" }
        if rep == "holiday" { return dayType == "holiday" }
        if let itemDate = itemDate, !itemDate.isEmpty {
            let dOnly = String(itemDate.prefix(10))
            if rep == "none" { return dOnly == dateStr }
            if dOnly > dateStr { return false }
            let df = DateFormatter()
            df.dateFormat = "yyyy-MM-dd"
            guard let d1 = df.date(from: dOnly), let d2 = df.date(from: dateStr) else { return dOnly == dateStr }
            let c1 = Calendar.current.dateComponents([.weekday, .day, .month], from: d1)
            let c2 = Calendar.current.dateComponents([.weekday, .day, .month], from: d2)
            if rep == "weekly" { return c1.weekday == c2.weekday }
            if rep == "monthly" { return c1.day == c2.day }
            if rep == "yearly" { return c1.month == c2.month && c1.day == c2.day }
        }
        return rep != "none"
    }

    private static func defaultDayType(dateStr: String, classifications: [String: String]) -> String {
        if let explicit = classifications[dateStr], !explicit.isEmpty {
            return explicit
        }
        let df = DateFormatter()
        df.dateFormat = "yyyy-MM-dd"
        guard let date = df.date(from: dateStr) else { return "workday" }
        let cal = Calendar.current
        let weekday = cal.component(.weekday, from: date) // 1=Sun, 7=Sat
        if weekday == 1 { return "holiday" }
        if weekday == 7 {
            let day = cal.component(.day, from: date)
            let occurrence = (day - 1) / 7 + 1
            if occurrence == 2 || occurrence == 4 { return "holiday" }
        }
        return "workday"
    }

    private static func fetchRawGist() async -> (filename: String, json: [String: Any])? {
        guard GistSecrets.isConfigured,
              let url = URL(string: "https://api.github.com/gists/\(GistSecrets.gistId)") else {
            return nil
        }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        req.httpMethod = "GET"
        req.setValue("Bearer \(GistSecrets.token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("TaskManagerWidgets/1.2", forHTTPHeaderField: "User-Agent")

        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              let http = resp as? HTTPURLResponse,
              (200...299).contains(http.statusCode),
              let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let files = root["files"] as? [String: Any] else {
            return nil
        }

        let chosenKey = files[GistSecrets.filename] != nil ? GistSecrets.filename : files.keys.first
        guard let filename = chosenKey,
              let fileObj = files[filename] as? [String: Any],
              let content = fileObj["content"] as? String,
              let contentData = content.data(using: .utf8),
              let parsed = try? JSONSerialization.jsonObject(with: contentData) as? [String: Any] else {
            return nil
        }
        return (filename, parsed)
    }

    private static func patchRawGist(filename: String, json: [String: Any]) async -> Bool {
        guard GistSecrets.isConfigured,
              let url = URL(string: "https://api.github.com/gists/\(GistSecrets.gistId)"),
              let contentData = try? JSONSerialization.data(withJSONObject: json),
              let contentString = String(data: contentData, encoding: .utf8) else {
            return false
        }
        let body: [String: Any] = [
            "files": [
                filename: ["content": contentString]
            ]
        ]
        guard let bodyData = try? JSONSerialization.data(withJSONObject: body) else { return false }

        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        req.httpMethod = "PATCH"
        req.setValue("Bearer \(GistSecrets.token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.setValue("TaskManagerWidgets/1.2", forHTTPHeaderField: "User-Agent")
        req.httpBody = bodyData

        guard let (_, resp) = try? await URLSession.shared.data(for: req),
              let http = resp as? HTTPURLResponse else {
            return false
        }
        return (200...299).contains(http.statusCode)
    }

    public static func deriveSnapshot(from data: [String: Any], now: Date = Date()) -> WidgetSnapshot {
        let tasks = (data["tasks"] as? [[String: Any]]) ?? []
        let goals = (data["goals"] as? [[String: Any]]) ?? []
        let routines = (data["routines"] as? [[String: Any]]) ?? []
        let events = (data["dayEvents"] as? [[String: Any]]) ?? []
        let classifications = (data["dayClassifications"] as? [String: String]) ?? [:]

        let today = todayStr(now)
        let todayType = defaultDayType(dateStr: today, classifications: classifications)
        let cal = Calendar.current
        let nowMins = cal.component(.hour, from: now) * 60 + cal.component(.minute, from: now)

        var goalMap: [String: [String: Any]] = [:]
        for g in goals {
            if let id = g["id"] as? String { goalMap[id] = g }
        }

        func isShadow(_ t: [String: Any]) -> Bool {
            if (t["isShadow"] as? Bool) == true { return true }
            if let gid = t["goalId"] as? String, (goalMap[gid]?["isShadow"] as? Bool) == true { return true }
            return false
        }

        func isRepeating(_ t: [String: Any]) -> Bool {
            let rep = (t["repeat"] as? String)?.lowercased() ?? "none"
            if rep != "none" && !rep.isEmpty { return true }
            if let rem = t["reminder"] as? [String: Any],
               (rem["enabled"] as? Bool) == true,
               let freq = (rem["frequency"] as? String)?.lowercased(),
               freq != "once" && !freq.isEmpty {
                return true
            }
            return false
        }

        let liveTasks = tasks.filter { ($0["isPastSnapshot"] as? Bool) != true }
        let realActive = liveTasks.filter {
            ($0["isEmptyTimeTask"] as? Bool) != true &&
            ($0["status"] as? String) == "in_progress"
        }.sorted { (($0["order"] as? Int) ?? 0) < (($1["order"] as? Int) ?? 0) }

        let realPending = liveTasks.filter {
            ($0["isEmptyTimeTask"] as? Bool) != true &&
            ($0["status"] as? String) == "pending" &&
            !(((isRepeating($0)) && (($0["completedDates"] as? [String])?.contains(today) == true))) &&
            !(($0["skippedDates"] as? [String])?.contains(today) == true)
        }.sorted { (($0["order"] as? Int) ?? 0) < (($1["order"] as? Int) ?? 0) }

        let mainTask = realActive.first(where: { !isShadow($0) }) ?? realActive.first ?? realPending.first(where: { !isShadow($0) }) ?? realPending.first
        let mainId = mainTask?["id"] as? String

        let shadowTasks = realActive.filter { ($0["id"] as? String) != mainId && isShadow($0) }
        let shadowTitles = shadowTasks.compactMap { $0["title"] as? String }

        // Previous completed task (most recent)
        let completed = liveTasks.filter {
            ($0["isEmptyTimeTask"] as? Bool) != true &&
            ((($0["status"] as? String) == "completed") || (isRepeating($0) && (($0["completedDates"] as? [String])?.contains(today) == true)))
        }.sorted {
            let a = ($0["completedAt"] as? String) ?? ""
            let b = ($1["completedAt"] as? String) ?? ""
            if a != b { return a > b }
            return (($0["order"] as? Int) ?? 0) > (($1["order"] as? Int) ?? 0)
        }
        let prevTitle = completed.first?["title"] as? String

        // Next queued task (excluding active main & shadow tasks)
        let nextTask = realPending.first(where: { ($0["id"] as? String) != mainId })
        let nextTitle = nextTask?["title"] as? String

        // Events + Routines split by Ended / Due / Next
        var endedCount = 0
        var dueCount = 0
        var nextCount = 0

        for ev in events where (ev["isPastSnapshot"] as? Bool) != true {
            if (ev["completedDates"] as? [String])?.contains(today) == true { continue }
            guard isDateMatch(
                dateStr: today,
                dayType: todayType,
                itemDate: ev["date"] as? String,
                repeatRule: ev["repeat"] as? String,
                dayTypeTag: ev["dayTypeLabel"] as? String
            ) else { continue }
            let startMin = parseTimeMinutes(ev["time"] as? String)
            let dur = max(0, (ev["duration"] as? Int) ?? 0)
            if startMin >= 9999 { nextCount += 1; continue }
            if dur <= 0 {
                if startMin < nowMins { endedCount += 1 }
                else if startMin == nowMins { dueCount += 1 }
                else { nextCount += 1 }
            } else {
                let endMin = startMin + dur
                if endMin < nowMins { endedCount += 1 }
                else if nowMins >= startMin && nowMins <= endMin { dueCount += 1 }
                else { nextCount += 1 }
            }
        }

        for r in routines where (r["isPastSnapshot"] as? Bool) != true {
            if (r["completedDates"] as? [String])?.contains(today) == true { continue }
            guard isDateMatch(
                dateStr: today,
                dayType: todayType,
                itemDate: nil,
                repeatRule: (r["frequency"] as? String) ?? "daily",
                dayTypeTag: r["dayTypeTag"] as? String
            ) else { continue }
            let startMin = parseTimeMinutes(r["time"] as? String)
            let dur = max(0, (r["defaultDuration"] as? Int) ?? 0)
            if startMin >= 9999 { nextCount += 1; continue }
            if dur <= 0 {
                if startMin < nowMins { endedCount += 1 }
                else if startMin == nowMins { dueCount += 1 }
                else { nextCount += 1 }
            } else {
                let endMin = startMin + dur
                if endMin < nowMins { endedCount += 1 }
                else if nowMins >= startMin && nowMins <= endMin { dueCount += 1 }
                else { nextCount += 1 }
            }
        }

        // Inventory summary
        let invTasks = liveTasks.filter { ($0["status"] as? String) == "inventory" && ($0["isEmptyTimeTask"] as? Bool) != true }
        let invGoalKeys = Set(invTasks.map { ($0["goalId"] as? String) ?? "__general__" })
        let invTotalMins = invTasks.reduce(0) { $0 + max(0, ($1["estimatedDuration"] as? Int) ?? 0) }
        let invHoursStr = String(format: "%.1f", Double(invTotalMins) / 60.0)

        // Top 3 Monthly Goals (non-shadow, non-routine, non-reminder)
        var goalTotals: [String: (label: String, count: Int, minutes: Int)] = [:]
        for t in liveTasks {
            let status = (t["status"] as? String) ?? ""
            if status == "archived" || (t["isEmptyTimeTask"] as? Bool) == true { continue }
            let iType = (t["itemType"] as? String) ?? "regular"
            if iType == "routine" || iType == "reminder" { continue }
            if isShadow(t) { continue }
            let dur = max(0, (t["estimatedDuration"] as? Int) ?? 0)
            if dur <= 0 { continue }
            let gKey = (t["goalId"] as? String) ?? "__general__"
            let rawName = (t["goalId"] as? String).flatMap { goalMap[$0]?["name"] as? String } ?? "General"
            let shortLabel = String(rawName.split(separator: "—").first ?? Substring(rawName)).trimmingCharacters(in: .whitespaces)
            let cur = goalTotals[gKey] ?? (label: shortLabel, count: 0, minutes: 0)
            goalTotals[gKey] = (label: cur.label, count: cur.count + 1, minutes: cur.minutes + dur)
        }
        let topMonthly = goalTotals.values
            .sorted { $0.minutes > $1.minutes }
            .prefix(3)
            .map { MonthlyGoalSnapshot(label: $0.label, count: $0.count, minutes: $0.minutes) }

        let startedIso = (mainTask?["timerStartedAt"] as? String) ?? (mainTask?["activeLegStartedAt"] as? String)
        let isRunning = startedIso != nil && !(startedIso!.isEmpty)
        let goalName = (mainTask?["goalId"] as? String).flatMap { goalMap[$0]?["name"] as? String }

        return WidgetSnapshot(
            taskId: mainId,
            title: (mainTask?["title"] as? String) ?? "All queued tasks completed!",
            shadowTitle: shadowTitles.isEmpty ? nil : shadowTitles.joined(separator: " · "),
            goalName: goalName,
            isRunning: isRunning,
            timerStartedAtIso: isRunning ? startedIso : nil,
            accumulatedSeconds: (mainTask?["accumulatedActiveSeconds"] as? Int) ?? 0,
            estimatedMinutes: (mainTask?["estimatedDuration"] as? Int) ?? 0,
            prevTitle: prevTitle,
            nextTitle: nextTitle,
            endedEvents: endedCount,
            dueEvents: dueCount,
            nextEvents: nextCount,
            invGoals: invGoalKeys.count,
            invTasks: invTasks.count,
            invHours: invHoursStr,
            topMonthlyGoals: Array(topMonthly),
            updatedAt: now
        )
    }

    public static func fetchSnapshot() async -> WidgetSnapshot? {
        guard let fetched = await fetchRawGist() else { return nil }
        let snap = deriveSnapshot(from: fetched.json)
        SharedStore.saveSnapshot(snap)
        return snap
    }

    /// Performs a read-merge-write action directly on GitHub Gist without launching the app.
    public static func performTaskAction(_ action: String, taskId: String) async {
        guard var fetched = await fetchRawGist(),
              var tasks = fetched.json["tasks"] as? [[String: Any]],
              let idx = tasks.firstIndex(where: { ($0["id"] as? String) == taskId && ($0["isPastSnapshot"] as? Bool) != true }) else {
            return
        }

        let now = Date()
        let nowIso = isoFormatter.string(from: now)
        var t = tasks[idx]

        func stopTimer(_ item: inout [String: Any]) {
            let startIso = (item["timerStartedAt"] as? String) ?? (item["activeLegStartedAt"] as? String)
            if let s = parseIso(startIso) {
                let delta = max(0, Int(now.timeIntervalSince(s)))
                let prevAcc = (item["accumulatedActiveSeconds"] as? Int) ?? 0
                item["accumulatedActiveSeconds"] = prevAcc + delta
            }
            item.removeValue(forKey: "timerStartedAt")
            item.removeValue(forKey: "activeLegStartedAt")
        }

        switch action {
        case "toggle_timer":
            let startIso = (t["timerStartedAt"] as? String) ?? (t["activeLegStartedAt"] as? String)
            if startIso != nil && !startIso!.isEmpty {
                stopTimer(&t)
            } else {
                t["status"] = "in_progress"
                t["timerStartedAt"] = nowIso
                t["activeLegStartedAt"] = nowIso
                if t["pushedToActiveAt"] == nil { t["pushedToActiveAt"] = nowIso }
                if t["startedAt"] == nil { t["startedAt"] = nowIso }
            }
        case "return_queue":
            stopTimer(&t)
            t["status"] = "pending"
            t["manualOrderPinned"] = true
            t["order"] = 1
        case "return_inv":
            stopTimer(&t)
            t["status"] = "inventory"
        case "complete":
            stopTimer(&t)
            t["status"] = "completed"
            let dStr = todayStr(now)
            let hm = timeHHmm(now)
            t["completedAt"] = "\(dStr) \(hm)"
            t["endedAt"] = nowIso
            let accMins = max(0, ((t["accumulatedActiveSeconds"] as? Int) ?? 0) / 60)
            let estMins = max(0, (t["estimatedDuration"] as? Int) ?? 0)
            t["loggedTimeMinutes"] = accMins > 0 ? accMins : estMins
        default:
            return
        }

        t["lastUpdated"] = nowIso
        tasks[idx] = t
        fetched.json["tasks"] = tasks

        let saved = await patchRawGist(filename: fetched.filename, json: fetched.json)
        if saved {
            let snap = deriveSnapshot(from: fetched.json, now: now)
            SharedStore.saveSnapshot(snap)
        }
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadAllTimelines()
        #endif
    }

    /// Saves a quick note directly to GitHub Gist, auto-tagged with the active Goal & Task.
    public static func addQuickNote(_ text: String) async {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, var fetched = await fetchRawGist() else { return }

        let now = Date()
        let nowIso = isoFormatter.string(from: now)
        let snap = deriveSnapshot(from: fetched.json, now: now)

        var notes = (fetched.json["notes"] as? [[String: Any]]) ?? []
        var note: [String: Any] = [
            "id": "note-\(Int(now.timeIntervalSince1970 * 1000))",
            "content": trimmed,
            "noteType": snap.taskId != nil ? "task" : "general",
            "createdAt": nowIso,
            "date": todayStr(now),
            "time": timeHHmm(now),
            "source": "ios-widget"
        ]
        if let tid = snap.taskId {
            note["taskId"] = tid
            note["taskTitle"] = snap.title
        }
        if let gName = snap.goalName {
            note["goalName"] = gName
        }

        notes.insert(note, at: 0)
        fetched.json["notes"] = notes
        _ = await patchRawGist(filename: fetched.filename, json: fetched.json)
    }
}
