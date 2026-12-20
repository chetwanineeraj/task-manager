import ActivityKit
import SwiftUI
import WidgetKit

// MARK: - Formatting Helper
private func formatElapsed(_ seconds: Int, estimateMinutes: Int) -> String {
    if seconds > 0 {
        let m = seconds / 60
        let s = seconds % 60
        return String(format: "%d:%02d", m, s)
    }
    return estimateMinutes > 0 ? "\(estimateMinutes)m" : "0:00"
}

// MARK: - Widget Background Compatibility (iOS 16.1 & 17+)
private extension View {
    func masterWidgetBackground() -> some View {
        let bg = LinearGradient(
            colors: [Color(red: 0.059, green: 0.090, blue: 0.165), Color(red: 0.118, green: 0.161, blue: 0.231)],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
        if #available(iOS 17.0, *) {
            return self.containerBackground(for: .widget) { bg }
        } else {
            return self.background(bg)
        }
    }
}

// MARK: - Timeline Provider for Master View Home Widget
struct MasterViewProvider: TimelineProvider {
    func placeholder(in context: Context) -> MasterViewEntry {
        MasterViewEntry(date: Date(), snapshot: WidgetSnapshot(
            taskId: "preview",
            title: "Deep Focus Task",
            shadowTitle: "Morning Walk",
            isRunning: true,
            accumulatedSeconds: 740,
            estimatedMinutes: 45,
            prevTitle: "Review Notes",
            nextTitle: "Send Update",
            endedEvents: 1,
            dueEvents: 2,
            nextEvents: 3,
            invGoals: 4,
            invTasks: 12,
            invHours: "8.5"
        ))
    }

    func getSnapshot(in context: Context, completion: @escaping (MasterViewEntry) -> Void) {
        completion(MasterViewEntry(date: Date(), snapshot: SharedStore.loadSnapshot()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<MasterViewEntry>) -> Void) {
        let fallback = SharedStore.loadSnapshot()
        if GistSecrets.isConfigured {
            Task {
                let live = await GistClient.fetchSnapshot()
                let entry = MasterViewEntry(date: Date(), snapshot: live ?? fallback)
                let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: Date()) ?? Date().addingTimeInterval(900)
                completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
            }
        } else {
            let entry = MasterViewEntry(date: Date(), snapshot: fallback)
            let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: Date()) ?? Date().addingTimeInterval(900)
            completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
        }
    }
}

struct MasterViewEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
}

// MARK: - Master View Home Widget UI
struct MasterViewWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: MasterViewEntry

    var body: some View {
        let snap = entry.snapshot
        let isLarge = family == .systemLarge

        VStack(alignment: .leading, spacing: isLarge ? 10 : 6) {
            // 1. Active Task Card (no caption; title + live timer, shadow task, 4 action links, Prev/Next)
            VStack(alignment: .leading, spacing: isLarge ? 7 : 4) {
                HStack(alignment: .center, spacing: 6) {
                    Text(snap.title)
                        .font(.system(size: isLarge ? 15 : 13, weight: .bold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                    Spacer(minLength: 4)
                    if snap.isRunning, let startDate = snap.effectiveTimerStartDate {
                        Text(startDate, style: .timer)
                            .font(.system(size: isLarge ? 13 : 11, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.984, green: 0.749, blue: 0.141))
                            .multilineTextAlignment(.trailing)
                    } else {
                        Text(formatElapsed(snap.accumulatedSeconds, estimateMinutes: snap.estimatedMinutes))
                            .font(.system(size: isLarge ? 13 : 11, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                    }
                }

                if let shadow = snap.shadowTitle, !shadow.isEmpty {
                    Text(shadow)
                        .font(.system(size: 10, weight: .medium))
                        .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                        .lineLimit(1)
                }

                if let tid = snap.taskId, !tid.isEmpty {
                    HStack(spacing: 5) {
                        interactivePill(
                            label: snap.isRunning ? "⏸ Stop" : "▶ Start",
                            actionType: "toggle_timer",
                            taskId: tid,
                            bg: snap.isRunning ? Color.orange.opacity(0.30) : Color.blue.opacity(0.35),
                            fg: snap.isRunning ? Color(red: 0.984, green: 0.749, blue: 0.141) : Color(red: 0.576, green: 0.773, blue: 0.992)
                        )
                        interactivePill(
                            label: "↩ Q",
                            actionType: "return_queue",
                            taskId: tid,
                            bg: Color.white.opacity(0.14),
                            fg: .white
                        )
                        interactivePill(
                            label: "📦 Inv",
                            actionType: "return_inv",
                            taskId: tid,
                            bg: Color.indigo.opacity(0.35),
                            fg: Color(red: 0.647, green: 0.706, blue: 0.988)
                        )
                        interactivePill(
                            label: "✓ Done",
                            actionType: "complete",
                            taskId: tid,
                            bg: Color.green.opacity(0.30),
                            fg: Color(red: 0.290, green: 0.871, blue: 0.502)
                        )
                        if #available(iOS 17.0, *) {
                            Button(intent: RefreshWidgetIntent()) {
                                Image(systemName: "arrow.clockwise")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(Color.white.opacity(0.75))
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 5)
                                    .background(Color.white.opacity(0.10))
                                    .cornerRadius(6)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }

                HStack {
                    Text("Prev: \(snap.prevTitle ?? "—")")
                        .font(.system(size: 9))
                        .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                        .lineLimit(1)
                    Spacer(minLength: 8)
                    Text("Next: \(snap.nextTitle ?? "—")")
                        .font(.system(size: 9, weight: .medium))
                        .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                        .lineLimit(1)
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, isLarge ? 10 : 7)
            .background(Color(red: 0.114, green: 0.306, blue: 0.847).opacity(0.28))
            .overlay(
                RoundedRectangle(cornerRadius: 10)
                    .stroke(Color(red: 0.220, green: 0.741, blue: 0.973).opacity(0.45), lineWidth: 1)
            )
            .cornerRadius(10)

            // 2. Events Row (ENDED | DUE | NEXT)
            HStack(spacing: 6) {
                eventBox(label: "ENDED", count: snap.endedEvents, color: Color(red: 0.580, green: 0.639, blue: 0.722))
                eventBox(label: "DUE", count: snap.dueEvents, color: Color(red: 0.984, green: 0.749, blue: 0.141))
                eventBox(label: "NEXT", count: snap.nextEvents, color: Color(red: 0.290, green: 0.871, blue: 0.502))
            }

            // 3. Task Inventory Summary Bar
            HStack {
                Text("TASK INVENTORY")
                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                    .foregroundColor(Color(red: 0.647, green: 0.706, blue: 0.988))
                Spacer()
                Text("\(snap.invGoals)G | \(snap.invTasks)T | \(snap.invHours)h")
                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                    .foregroundColor(.white)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, isLarge ? 8 : 5)
            .background(Color(red: 0.118, green: 0.161, blue: 0.231).opacity(0.9))
            .cornerRadius(8)

            if isLarge {
                Spacer(minLength: 0)
                Link(destination: URL(string: "taskmanager://action?type=add_note")!) {
                    HStack {
                        Text("📝 Write a quick note...")
                            .font(.system(size: 11))
                            .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                        Spacer()
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 8)
                    .background(Color(red: 0.118, green: 0.161, blue: 0.231).opacity(0.9))
                    .overlay(
                        RoundedRectangle(cornerRadius: 8)
                            .stroke(Color.gray.opacity(0.4), lineWidth: 1)
                    )
                    .cornerRadius(8)
                }
            }
        }
        .padding(isLarge ? 12 : 10)
        .masterWidgetBackground()
    }

    @ViewBuilder
    private func interactivePill(label: String, actionType: String, taskId: String, bg: Color, fg: Color) -> some View {
        let content = Text(label)
            .font(.system(size: 9, weight: .bold))
            .foregroundColor(fg)
            .lineLimit(1)
            .minimumScaleFactor(0.75)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 5)
            .background(bg)
            .cornerRadius(6)

        if #available(iOS 17.0, *) {
            switch actionType {
            case "toggle_timer":
                Button(intent: ToggleTimerIntent(taskId: taskId)) { content }.buttonStyle(.plain)
            case "return_queue":
                Button(intent: ReturnQueueIntent(taskId: taskId)) { content }.buttonStyle(.plain)
            case "return_inv":
                Button(intent: ReturnInvIntent(taskId: taskId)) { content }.buttonStyle(.plain)
            default:
                Button(intent: CompleteTaskIntent(taskId: taskId)) { content }.buttonStyle(.plain)
            }
        } else {
            let raw = "taskmanager://action?type=\(actionType)&taskId=\(taskId)"
            let dest = URL(string: raw.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "taskmanager://open")!
            Link(destination: dest) { content }
        }
    }

    private func eventBox(label: String, count: Int, color: Color) -> some View {
        HStack {
            Text(label)
                .font(.system(size: 8, weight: .bold, design: .monospaced))
                .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
            Spacer()
            Text("\(count)")
                .font(.system(size: 11, weight: .bold, design: .monospaced))
                .foregroundColor(color)
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 5)
        .background(Color(red: 0.118, green: 0.161, blue: 0.231).opacity(0.9))
        .cornerRadius(7)
    }
}

struct MasterViewWidget: Widget {
    let kind: String = "MasterViewWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: MasterViewProvider()) { entry in
            MasterViewWidgetView(entry: entry)
        }
        .configurationDisplayName("Task Manager Master View")
        .description("Live active task, shadow task, events summary, and inventory.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

// MARK: - Live Activity (Dynamic Island + Lock Screen)
struct TaskLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TaskActivityAttributes.self) { context in
            // Lock Screen / Banner presentation
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .center, spacing: 8) {
                    Circle()
                        .fill(context.state.isRunning ? Color.orange : Color(red: 0.220, green: 0.741, blue: 0.973))
                        .frame(width: 8, height: 8)
                    Text(context.state.title)
                        .font(.system(size: 15, weight: .bold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                    Spacer()
                    if context.state.isRunning, let startDate = context.state.timerStartedAt {
                        Text(startDate, style: .timer)
                            .font(.system(size: 15, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.984, green: 0.749, blue: 0.141))
                            .multilineTextAlignment(.trailing)
                    } else {
                        Text(formatElapsed(context.state.accumulatedSeconds, estimateMinutes: context.state.estimatedMinutes))
                            .font(.system(size: 14, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                    }
                }
                if let shadow = context.state.shadowTitle, !shadow.isEmpty {
                    Text(shadow)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundColor(Color.white.opacity(0.65))
                        .lineLimit(1)
                }
                if let goal = context.state.goalName, !goal.isEmpty {
                    Text(goal)
                        .font(.system(size: 10, weight: .semibold, design: .monospaced))
                        .foregroundColor(Color(red: 0.647, green: 0.706, blue: 0.988))
                        .lineLimit(1)
                }
            }
            .padding(14)
            .activityBackgroundTint(Color(red: 0.059, green: 0.090, blue: 0.165))
            .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(context.state.title)
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(.white)
                            .lineLimit(1)
                        if let shadow = context.state.shadowTitle, !shadow.isEmpty {
                            Text(shadow)
                                .font(.system(size: 10))
                                .foregroundColor(Color.white.opacity(0.65))
                                .lineLimit(1)
                        }
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if context.state.isRunning, let startDate = context.state.timerStartedAt {
                        Text(startDate, style: .timer)
                            .font(.system(size: 14, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.984, green: 0.749, blue: 0.141))
                            .multilineTextAlignment(.trailing)
                    } else {
                        Text(formatElapsed(context.state.accumulatedSeconds, estimateMinutes: context.state.estimatedMinutes))
                            .font(.system(size: 13, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack {
                        Text(context.state.isRunning ? "Running" : "Paused")
                            .font(.system(size: 10, weight: .bold, design: .monospaced))
                            .foregroundColor(context.state.isRunning ? .orange : .cyan)
                        Spacer()
                        if context.state.estimatedMinutes > 0 {
                            Text("Est \(context.state.estimatedMinutes)m")
                                .font(.system(size: 10, design: .monospaced))
                                .foregroundColor(.secondary)
                        }
                    }
                }
            } compactLeading: {
                Image(systemName: context.state.isRunning ? "timer" : "pause.circle.fill")
                    .foregroundColor(context.state.isRunning ? .orange : .cyan)
            } compactTrailing: {
                if context.state.isRunning, let startDate = context.state.timerStartedAt {
                    Text(startDate, style: .timer)
                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                        .foregroundColor(.orange)
                        .frame(maxWidth: 52)
                } else {
                    Text(formatElapsed(context.state.accumulatedSeconds, estimateMinutes: context.state.estimatedMinutes))
                        .font(.system(size: 11, weight: .bold, design: .monospaced))
                        .foregroundColor(.cyan)
                }
            } minimal: {
                Image(systemName: context.state.isRunning ? "timer" : "checkmark.circle")
                    .foregroundColor(context.state.isRunning ? .orange : .cyan)
            }
        }
    }
}

// MARK: - Standalone Widget 1: Active Task + 4 Actions
struct ActiveTaskWidget: Widget {
    let kind: String = "ActiveTaskWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: MasterViewProvider()) { entry in
            let snap = entry.snapshot
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .center, spacing: 6) {
                    Text(snap.title)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                    Spacer(minLength: 4)
                    if snap.isRunning, let startDate = snap.effectiveTimerStartDate {
                        Text(startDate, style: .timer)
                            .font(.system(size: 12, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.984, green: 0.749, blue: 0.141))
                            .multilineTextAlignment(.trailing)
                    } else {
                        Text(formatElapsed(snap.accumulatedSeconds, estimateMinutes: snap.estimatedMinutes))
                            .font(.system(size: 12, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                    }
                }
                if let shadow = snap.shadowTitle, !shadow.isEmpty {
                    Text(shadow)
                        .font(.system(size: 10, weight: .medium))
                        .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
                if let tid = snap.taskId, !tid.isEmpty {
                    HStack(spacing: 5) {
                        if #available(iOS 17.0, *) {
                            Button(intent: ToggleTimerIntent(taskId: tid)) {
                                Text(snap.isRunning ? "⏸ Stop" : "▶ Start")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(snap.isRunning ? Color(red: 0.984, green: 0.749, blue: 0.141) : Color(red: 0.576, green: 0.773, blue: 0.992))
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(snap.isRunning ? Color.orange.opacity(0.30) : Color.blue.opacity(0.35))
                                    .cornerRadius(7)
                            }
                            .buttonStyle(.plain)
                            Button(intent: ReturnQueueIntent(taskId: tid)) {
                                Text("↩ Q")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(.white)
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(Color.white.opacity(0.14))
                                    .cornerRadius(7)
                            }
                            .buttonStyle(.plain)
                            Button(intent: ReturnInvIntent(taskId: tid)) {
                                Text("📦 Inv")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(Color(red: 0.647, green: 0.706, blue: 0.988))
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(Color.indigo.opacity(0.35))
                                    .cornerRadius(7)
                            }
                            .buttonStyle(.plain)
                            Button(intent: CompleteTaskIntent(taskId: tid)) {
                                Text("✓ Done")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(Color(red: 0.290, green: 0.871, blue: 0.502))
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(Color.green.opacity(0.30))
                                    .cornerRadius(7)
                            }
                            .buttonStyle(.plain)
                        } else {
                            Link(destination: URL(string: "taskmanager://action?type=toggle_timer&taskId=\(tid)".addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "taskmanager://open")!) {
                                Text(snap.isRunning ? "⏸ Stop" : "▶ Start")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(snap.isRunning ? Color(red: 0.984, green: 0.749, blue: 0.141) : Color(red: 0.576, green: 0.773, blue: 0.992))
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(snap.isRunning ? Color.orange.opacity(0.30) : Color.blue.opacity(0.35))
                                    .cornerRadius(7)
                            }
                            Link(destination: URL(string: "taskmanager://action?type=return_queue&taskId=\(tid)".addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "taskmanager://open")!) {
                                Text("↩ Q")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(.white)
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(Color.white.opacity(0.14))
                                    .cornerRadius(7)
                            }
                            Link(destination: URL(string: "taskmanager://action?type=return_inv&taskId=\(tid)".addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "taskmanager://open")!) {
                                Text("📦 Inv")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(Color(red: 0.647, green: 0.706, blue: 0.988))
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(Color.indigo.opacity(0.35))
                                    .cornerRadius(7)
                            }
                            Link(destination: URL(string: "taskmanager://action?type=complete&taskId=\(tid)".addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "taskmanager://open")!) {
                                Text("✓ Done")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(Color(red: 0.290, green: 0.871, blue: 0.502))
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(Color.green.opacity(0.30))
                                    .cornerRadius(7)
                            }
                        }
                    }
                }
            }
            .padding(12)
            .masterWidgetBackground()
        }
        .configurationDisplayName("1. Active Task")
        .description("Active focus task, live timer, shadow task, and 4 quick actions.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Standalone Widget 2: Prev & Next Queue
struct PrevNextWidget: Widget {
    let kind: String = "PrevNextWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: MasterViewProvider()) { entry in
            let snap = entry.snapshot
            VStack(alignment: .leading, spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("PREVIOUS")
                        .font(.system(size: 8, weight: .bold, design: .monospaced))
                        .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                    Text(snap.prevTitle ?? "None completed")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(Color.white.opacity(0.85))
                        .lineLimit(1)
                }
                Divider().background(Color.white.opacity(0.15))
                VStack(alignment: .leading, spacing: 2) {
                    Text("UP NEXT")
                        .font(.system(size: 8, weight: .bold, design: .monospaced))
                        .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                    Text(snap.nextTitle ?? "Queue empty")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .padding(12)
            .masterWidgetBackground()
        }
        .configurationDisplayName("2. Prev / Next Queue")
        .description("Shows the last completed task and the next queued task.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Standalone Widget 3: Events Summary (Ended | Due | Next)
struct EventsSummaryWidget: Widget {
    let kind: String = "EventsSummaryWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: MasterViewProvider()) { entry in
            let snap = entry.snapshot
            VStack(alignment: .leading, spacing: 8) {
                Text("TODAY'S EVENTS")
                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                    .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                HStack(spacing: 8) {
                    VStack(spacing: 2) {
                        Text("\(snap.endedEvents)")
                            .font(.system(size: 20, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                        Text("ENDED")
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .foregroundColor(Color.white.opacity(0.6))
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .background(Color.white.opacity(0.08))
                    .cornerRadius(8)

                    VStack(spacing: 2) {
                        Text("\(snap.dueEvents)")
                            .font(.system(size: 20, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.984, green: 0.749, blue: 0.141))
                        Text("DUE")
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .foregroundColor(Color.white.opacity(0.6))
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .background(Color.orange.opacity(0.16))
                    .cornerRadius(8)

                    VStack(spacing: 2) {
                        Text("\(snap.nextEvents)")
                            .font(.system(size: 20, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.290, green: 0.871, blue: 0.502))
                        Text("NEXT")
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .foregroundColor(Color.white.opacity(0.6))
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .background(Color.green.opacity(0.16))
                    .cornerRadius(8)
                }
                Spacer(minLength: 0)
            }
            .padding(12)
            .masterWidgetBackground()
        }
        .configurationDisplayName("3. Events Summary")
        .description("Today's Ended, Due Now, and Upcoming events counts.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Standalone Widget 4: Task Inventory (G | T | h)
struct InventorySummaryWidget: Widget {
    let kind: String = "InventorySummaryWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: MasterViewProvider()) { entry in
            let snap = entry.snapshot
            VStack(alignment: .leading, spacing: 6) {
                Text("TASK INVENTORY")
                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                    .foregroundColor(Color(red: 0.647, green: 0.706, blue: 0.988))
                Spacer(minLength: 0)
                HStack(alignment: .lastTextBaseline, spacing: 10) {
                    VStack(alignment: .leading) {
                        Text("\(snap.invGoals)")
                            .font(.system(size: 22, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.647, green: 0.706, blue: 0.988))
                        Text("GOALS")
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .foregroundColor(Color.white.opacity(0.6))
                    }
                    VStack(alignment: .leading) {
                        Text("\(snap.invTasks)")
                            .font(.system(size: 22, weight: .bold, design: .monospaced))
                            .foregroundColor(.white)
                        Text("TASKS")
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .foregroundColor(Color.white.opacity(0.6))
                    }
                    VStack(alignment: .leading) {
                        Text("\(snap.invHours)h")
                            .font(.system(size: 22, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                        Text("HOURS")
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .foregroundColor(Color.white.opacity(0.6))
                    }
                    Spacer(minLength: 0)
                }
                Spacer(minLength: 0)
            }
            .padding(12)
            .masterWidgetBackground()
        }
        .configurationDisplayName("4. Task Inventory")
        .description("Total goals, tasks, and hours sitting in Task Inventory.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Standalone Widget 5: Monthly Horizon (Top 3 Goals)
struct MonthlyHorizonWidget: Widget {
    let kind: String = "MonthlyHorizonWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: MasterViewProvider()) { entry in
            let goals = Array(entry.snapshot.topMonthlyGoals.prefix(3))
            VStack(alignment: .leading, spacing: 6) {
                Text("MONTHLY HORIZON")
                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                    .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                if goals.isEmpty {
                    Text("No goals scheduled yet this month")
                        .font(.system(size: 11))
                        .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                } else {
                    ForEach(Array(goals.enumerated()), id: \.offset) { idx, mg in
                        HStack(spacing: 6) {
                            Text("\(idx + 1). \(mg.label)")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(.white)
                                .lineLimit(1)
                            Spacer(minLength: 4)
                            Text("\(mg.count)")
                                .font(.system(size: 10, weight: .bold, design: .monospaced))
                                .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                            Text(String(format: "%.1fh", Double(mg.minutes) / 60.0))
                                .font(.system(size: 11, weight: .bold, design: .monospaced))
                                .foregroundColor(Color(red: 0.220, green: 0.741, blue: 0.973))
                        }
                        .padding(.horizontal, 8)
                        .padding(.vertical, 5)
                        .background(Color.white.opacity(0.08))
                        .cornerRadius(6)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(12)
            .masterWidgetBackground()
        }
        .configurationDisplayName("5. Monthly Horizon")
        .description("Top 3 goals by allocated hours this month.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Standalone Widget 6: Quick Note Capture
struct QuickNoteWidget: Widget {
    let kind: String = "QuickNoteWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: MasterViewProvider()) { entry in
            Link(destination: URL(string: "taskmanager://action?type=quick_note")!) {
                VStack(alignment: .leading, spacing: 6) {
                    Image(systemName: "square.and.pencil")
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundColor(Color(red: 0.984, green: 0.749, blue: 0.141))
                    Spacer(minLength: 0)
                    Text("Quick Note")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(.white)
                    Text(entry.snapshot.taskId != nil ? "Tags: \(entry.snapshot.title)" : "Tap to write a note")
                        .font(.system(size: 10))
                        .foregroundColor(Color(red: 0.580, green: 0.639, blue: 0.722))
                        .lineLimit(1)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .padding(12)
                .masterWidgetBackground()
            }
        }
        .configurationDisplayName("6. Quick Note")
        .description("One-tap launch to capture a note auto-tagged to the active task.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct TaskManagerWidgetBundle: WidgetBundle {
    var body: some Widget {
        MasterViewWidget()
        ActiveTaskWidget()
        PrevNextWidget()
        EventsSummaryWidget()
        InventorySummaryWidget()
        MonthlyHorizonWidget()
        QuickNoteWidget()
        TaskLiveActivityWidget()
    }
}
