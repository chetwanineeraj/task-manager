import Foundation
import UserNotifications

final class NotificationManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationManager()
    static let taskCategoryId = "TASK_ACTIVE_CATEGORY"
    static let actionToggleTimer = "ACTION_TOGGLE_TIMER"
    static let actionQueue = "ACTION_RETURN_QUEUE"
    static let actionComplete = "ACTION_COMPLETE"

    /// Called when the user taps a notification action button.
    var onAction: ((String, String?) -> Void)?

    private override init() {
        super.init()
    }

    func configure() {
        let center = UNUserNotificationCenter.current()
        center.delegate = self

        let toggleAction = UNNotificationAction(
            identifier: Self.actionToggleTimer,
            title: "Start / Pause",
            options: [.foreground]
        )
        let queueAction = UNNotificationAction(
            identifier: Self.actionQueue,
            title: "↩ Queue",
            options: [.foreground]
        )
        let completeAction = UNNotificationAction(
            identifier: Self.actionComplete,
            title: "✓ Complete",
            options: [.foreground]
        )

        let category = UNNotificationCategory(
            identifier: Self.taskCategoryId,
            actions: [toggleAction, queueAction, completeAction],
            intentIdentifiers: [],
            options: [.customDismissAction]
        )
        center.setNotificationCategories([category])
    }

    func requestPermission(completion: ((Bool) -> Void)? = nil) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            completion?(granted)
        }
    }

    func schedule(
        id: String,
        title: String,
        body: String,
        fireDate: Date,
        taskId: String?,
        withTaskActions: Bool,
        urgent: Bool
    ) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = urgent ? .defaultCritical : .default
        if urgent {
            content.interruptionLevel = .timeSensitive
        }
        if withTaskActions {
            content.categoryIdentifier = Self.taskCategoryId
        }
        if let taskId = taskId {
            content.userInfo = ["taskId": taskId]
        }

        let interval = max(1, fireDate.timeIntervalSinceNow)
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
        let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)

        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
        UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
    }

    func cancel(id: String) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
    }

    func cancelAll() {
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    }

    // Show banners even when app is in foreground.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .list])
    }

    // Handle action buttons tapped from the notification banner / lock screen.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let taskId = response.notification.request.content.userInfo["taskId"] as? String
        let mappedAction: String?
        switch response.actionIdentifier {
        case Self.actionToggleTimer:
            mappedAction = "toggle_timer"
        case Self.actionQueue:
            mappedAction = "return_queue"
        case Self.actionComplete:
            mappedAction = "complete"
        default:
            mappedAction = nil
        }

        if let action = mappedAction {
            if let handler = onAction {
                handler(action, taskId)
            } else {
                SharedStore.savePendingAction(PendingNativeAction(action: action, taskId: taskId))
            }
        }
        completionHandler()
    }
}
