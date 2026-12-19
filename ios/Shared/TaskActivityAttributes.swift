import Foundation
#if canImport(ActivityKit)
import ActivityKit

@available(iOS 16.1, *)
public struct TaskActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var title: String
        public var shadowTitle: String?
        public var goalName: String?
        public var isRunning: Bool
        public var timerStartedAt: Date?
        public var accumulatedSeconds: Int
        public var estimatedMinutes: Int

        public init(
            title: String,
            shadowTitle: String? = nil,
            goalName: String? = nil,
            isRunning: Bool = false,
            timerStartedAt: Date? = nil,
            accumulatedSeconds: Int = 0,
            estimatedMinutes: Int = 0
        ) {
            self.title = title
            self.shadowTitle = shadowTitle
            self.goalName = goalName
            self.isRunning = isRunning
            self.timerStartedAt = timerStartedAt
            self.accumulatedSeconds = accumulatedSeconds
            self.estimatedMinutes = estimatedMinutes
        }
    }

    public var taskId: String

    public init(taskId: String) {
        self.taskId = taskId
    }
}
#endif

public struct MonthlyGoalSnapshot: Codable, Hashable {
    public var label: String
    public var count: Int
    public var minutes: Int

    public init(label: String, count: Int, minutes: Int) {
        self.label = label
        self.count = count
        self.minutes = minutes
    }
}

public struct WidgetSnapshot: Codable {
    public var taskId: String?
    public var title: String
    public var shadowTitle: String?
    public var goalName: String?
    public var isRunning: Bool
    public var timerStartedAtIso: String?
    public var accumulatedSeconds: Int
    public var estimatedMinutes: Int
    public var prevTitle: String?
    public var nextTitle: String?
    public var endedEvents: Int
    public var dueEvents: Int
    public var nextEvents: Int
    public var invGoals: Int
    public var invTasks: Int
    public var invHours: String
    public var topMonthlyGoals: [MonthlyGoalSnapshot]
    public var updatedAt: Date

    public init(
        taskId: String? = nil,
        title: String = "All queued tasks completed!",
        shadowTitle: String? = nil,
        goalName: String? = nil,
        isRunning: Bool = false,
        timerStartedAtIso: String? = nil,
        accumulatedSeconds: Int = 0,
        estimatedMinutes: Int = 0,
        prevTitle: String? = nil,
        nextTitle: String? = nil,
        endedEvents: Int = 0,
        dueEvents: Int = 0,
        nextEvents: Int = 0,
        invGoals: Int = 0,
        invTasks: Int = 0,
        invHours: String = "0.0",
        topMonthlyGoals: [MonthlyGoalSnapshot] = [],
        updatedAt: Date = Date()
    ) {
        self.taskId = taskId
        self.title = title
        self.shadowTitle = shadowTitle
        self.goalName = goalName
        self.isRunning = isRunning
        self.timerStartedAtIso = timerStartedAtIso
        self.accumulatedSeconds = accumulatedSeconds
        self.estimatedMinutes = estimatedMinutes
        self.prevTitle = prevTitle
        self.nextTitle = nextTitle
        self.endedEvents = endedEvents
        self.dueEvents = dueEvents
        self.nextEvents = nextEvents
        self.invGoals = invGoals
        self.invTasks = invTasks
        self.invHours = invHours
        self.topMonthlyGoals = topMonthlyGoals
        self.updatedAt = updatedAt
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.taskId = try c.decodeIfPresent(String.self, forKey: .taskId)
        self.title = (try c.decodeIfPresent(String.self, forKey: .title)) ?? "All queued tasks completed!"
        self.shadowTitle = try c.decodeIfPresent(String.self, forKey: .shadowTitle)
        self.goalName = try c.decodeIfPresent(String.self, forKey: .goalName)
        self.isRunning = (try c.decodeIfPresent(Bool.self, forKey: .isRunning)) ?? false
        self.timerStartedAtIso = try c.decodeIfPresent(String.self, forKey: .timerStartedAtIso)
        self.accumulatedSeconds = (try c.decodeIfPresent(Int.self, forKey: .accumulatedSeconds)) ?? 0
        self.estimatedMinutes = (try c.decodeIfPresent(Int.self, forKey: .estimatedMinutes)) ?? 0
        self.prevTitle = try c.decodeIfPresent(String.self, forKey: .prevTitle)
        self.nextTitle = try c.decodeIfPresent(String.self, forKey: .nextTitle)
        self.endedEvents = (try c.decodeIfPresent(Int.self, forKey: .endedEvents)) ?? 0
        self.dueEvents = (try c.decodeIfPresent(Int.self, forKey: .dueEvents)) ?? 0
        self.nextEvents = (try c.decodeIfPresent(Int.self, forKey: .nextEvents)) ?? 0
        self.invGoals = (try c.decodeIfPresent(Int.self, forKey: .invGoals)) ?? 0
        self.invTasks = (try c.decodeIfPresent(Int.self, forKey: .invTasks)) ?? 0
        self.invHours = (try c.decodeIfPresent(String.self, forKey: .invHours)) ?? "0.0"
        self.topMonthlyGoals = (try c.decodeIfPresent([MonthlyGoalSnapshot].self, forKey: .topMonthlyGoals)) ?? []
        self.updatedAt = (try c.decodeIfPresent(Date.self, forKey: .updatedAt)) ?? Date()
    }

    public var timerStartedAtDate: Date? {
        guard let iso = timerStartedAtIso, !iso.isEmpty else { return nil }
        let f1 = ISO8601DateFormatter()
        f1.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f1.date(from: iso) { return d }
        let f2 = ISO8601DateFormatter()
        return f2.date(from: iso)
    }

    /// Computes a virtual start date reflecting accumulatedSeconds so SwiftUI's
    /// native `Text(date, style: .timer)` ticks accurately from total elapsed time.
    public var effectiveTimerStartDate: Date? {
        guard isRunning else { return nil }
        if let started = timerStartedAtDate {
            return started.addingTimeInterval(TimeInterval(-accumulatedSeconds))
        }
        return Date().addingTimeInterval(TimeInterval(-accumulatedSeconds))
    }
}

public struct PendingNativeAction: Codable {
    public var action: String
    public var taskId: String?

    public init(action: String, taskId: String?) {
        self.action = action
        self.taskId = taskId
    }
}

public enum SharedStore {
    public static let appGroupId = "group.com.goalplanner.taskmanager"
    private static let snapshotKey = "master_widget_snapshot"
    private static let pendingActionKey = "pending_native_action"

    private static var defaults: UserDefaults {
        UserDefaults(suiteName: appGroupId) ?? .standard
    }

    public static func saveSnapshot(_ snapshot: WidgetSnapshot) {
        if let data = try? JSONEncoder().encode(snapshot) {
            defaults.set(data, forKey: snapshotKey)
        }
    }

    public static func loadSnapshot() -> WidgetSnapshot {
        guard let data = defaults.data(forKey: snapshotKey),
              let snap = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else {
            return WidgetSnapshot()
        }
        return snap
    }

    public static func savePendingAction(_ action: PendingNativeAction) {
        if let data = try? JSONEncoder().encode(action) {
            defaults.set(data, forKey: pendingActionKey)
        }
    }

    public static func consumePendingAction() -> PendingNativeAction? {
        guard let data = defaults.data(forKey: pendingActionKey),
              let act = try? JSONDecoder().decode(PendingNativeAction.self, from: data) else {
            return nil
        }
        defaults.removeObject(forKey: pendingActionKey)
        return act
    }
}
