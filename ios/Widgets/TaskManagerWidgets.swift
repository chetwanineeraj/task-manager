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
        let entry = MasterViewEntry(date: Date(), snapshot: SharedStore.loadSnapshot())
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: Date()) ?? Date().addingTimeInterval(900)
        completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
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
                        actionLink(
                            label: snap.isRunning ? "⏸ Pause" : "▶ Start",
                            url: "taskmanager://action?type=toggle_timer&taskId=\(tid)",
                            bg: snap.isRunning ? Color.orange.opacity(0.30) : Color.blue.opacity(0.35),
                            fg: snap.isRunning ? Color(red: 0.984, green: 0.749, blue: 0.141) : Color(red: 0.576, green: 0.773, blue: 0.992)
                        )
                        actionLink(
                            label: "↩ Queue",
                            url: "taskmanager://action?type=return_queue&taskId=\(tid)",
                            bg: Color.white.opacity(0.14),
                            fg: .white
                        )
                        actionLink(
                            label: "📦 Inv",
                            url: "taskmanager://action?type=return_inv&taskId=\(tid)",
                            bg: Color.indigo.opacity(0.35),
                            fg: Color(red: 0.647, green: 0.706, blue: 0.988)
                        )
                        actionLink(
                            label: "✓ Done",
                            url: "taskmanager://action?type=complete&taskId=\(tid)",
                            bg: Color.green.opacity(0.30),
                            fg: Color(red: 0.290, green: 0.871, blue: 0.502)
                        )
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

    private func actionLink(label: String, url: String, bg: Color, fg: Color) -> some View {
        let dest = URL(string: url.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "taskmanager://open")!
        return Link(destination: dest) {
            Text(label)
                .font(.system(size: 9, weight: .bold))
                .foregroundColor(fg)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 4)
                .background(bg)
                .cornerRadius(6)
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

@main
struct TaskManagerWidgetBundle: WidgetBundle {
    var body: some Widget {
        MasterViewWidget()
        TaskLiveActivityWidget()
    }
}
