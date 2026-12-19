import Foundation
import ActivityKit

final class LiveActivityManager {
    static let shared = LiveActivityManager()
    private init() {}

    func sync(snapshot: WidgetSnapshot) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }

        guard let taskId = snapshot.taskId, !taskId.isEmpty else {
            endAll()
            return
        }

        let state = TaskActivityAttributes.ContentState(
            title: snapshot.title,
            shadowTitle: snapshot.shadowTitle,
            goalName: snapshot.goalName,
            isRunning: snapshot.isRunning,
            timerStartedAt: snapshot.effectiveTimerStartDate,
            accumulatedSeconds: snapshot.accumulatedSeconds,
            estimatedMinutes: snapshot.estimatedMinutes
        )

        let existing = Activity<TaskActivityAttributes>.activities
        if let current = existing.first(where: { $0.attributes.taskId == taskId }) {
            Task {
                await current.update(using: state)
            }
            // Clean up any stale activities from previous tasks
            for other in existing where other.id != current.id {
                Task {
                    await other.end(dismissalPolicy: .immediate)
                }
            }
            return
        }

        // End previous task activities and start fresh for the new active task
        for other in existing {
            Task {
                await other.end(dismissalPolicy: .immediate)
            }
        }

        let attrs = TaskActivityAttributes(taskId: taskId)
        _ = try? Activity<TaskActivityAttributes>.request(
            attributes: attrs,
            contentState: state,
            pushType: nil
        )
    }

    func endAll() {
        for activity in Activity<TaskActivityAttributes>.activities {
            Task {
                await activity.end(dismissalPolicy: .immediate)
            }
        }
    }
}
