import AudioToolbox
import AVFoundation
import Foundation
import UserNotifications

final class NotificationManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationManager()
    static let taskCategoryId = "TASK_ACTIVE_CATEGORY"
    static let warningCategoryId = "TASK_WARNING_CATEGORY"
    static let actionToggleTimer = "ACTION_TOGGLE_TIMER"
    static let actionQueue = "ACTION_RETURN_QUEUE"
    static let actionComplete = "ACTION_COMPLETE"
    static let actionBreadcrumb = "ACTION_BREADCRUMB"

    /// Called when the user taps a notification action button.
    var onAction: ((String, String?) -> Void)?

    private var alarmPlayer: AVAudioPlayer?

    func playAlarmSound() {
        DispatchQueue.main.async {
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, mode: .default, options: [.duckOthers])
                try session.setActive(true)
            } catch {
                // Ignore session errors and still attempt playback
            }
            guard let url = Bundle.main.url(forResource: "alarm", withExtension: "caf") else {
                AudioServicesPlaySystemSound(1005)
                return
            }
            do {
                let player = try AVAudioPlayer(contentsOf: url)
                player.numberOfLoops = 0
                player.volume = 1.0
                player.prepareToPlay()
                player.play()
                self.alarmPlayer = player
            } catch {
                AudioServicesPlaySystemSound(1005)
            }
        }
    }

    func stopAlarmSound() {
        DispatchQueue.main.async {
            self.alarmPlayer?.stop()
            self.alarmPlayer = nil
            try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
        }
    }

    private override init() {
        super.init()
    }

    func configure() {
        let center = UNUserNotificationCenter.current()
        center.delegate = self

        let toggleAction = UNNotificationAction(
            identifier: Self.actionToggleTimer,
            title: "Start / Stop",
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

        let breadcrumbAction = UNNotificationAction(
            identifier: Self.actionBreadcrumb,
            title: "📝 Add Breadcrumb Note",
            options: [.foreground]
        )
        let warningCategory = UNNotificationCategory(
            identifier: Self.warningCategoryId,
            actions: [breadcrumbAction, completeAction],
            intentIdentifiers: [],
            options: [.customDismissAction]
        )
        center.setNotificationCategories([category, warningCategory])
    }

    func requestPermission(completion: ((Bool) -> Void)? = nil) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            completion?(granted)
        }
    }

    struct NotificationItem {
        let id: String
        let title: String
        let body: String
        let fireDate: Date
        let taskId: String?
        let withTaskActions: Bool
        let urgent: Bool
        let alarmSound: Bool
        let categoryOverride: String?
    }

    private let syncQueue = DispatchQueue(label: "com.goalplanner.taskmanager.notifications")

    private func makeRequest(from item: NotificationItem) -> UNNotificationRequest {
        let content = UNMutableNotificationContent()
        content.title = item.title
        content.body = item.body
        // Use our bundled 26s repeating `alarm.caf` for task-end hard stops,
        // and standard `.default` sound for gentle warnings and upcoming events.
        if item.alarmSound {
            content.sound = UNNotificationSound(named: UNNotificationSoundName("alarm.caf"))
        } else {
            content.sound = .default
        }
        content.interruptionLevel = .active
        if let cat = item.categoryOverride, !cat.isEmpty {
            content.categoryIdentifier = cat
        } else if item.withTaskActions {
            content.categoryIdentifier = Self.taskCategoryId
        }
        if let taskId = item.taskId {
            content.userInfo = ["taskId": taskId]
        }

        let interval = max(1, item.fireDate.timeIntervalSinceNow)
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
        return UNNotificationRequest(identifier: item.id, content: content, trigger: trigger)
    }

    func schedule(
        id: String,
        title: String,
        body: String,
        fireDate: Date,
        taskId: String?,
        withTaskActions: Bool,
        urgent: Bool,
        alarmSound: Bool = false,
        categoryOverride: String? = nil
    ) {
        let item = NotificationItem(
            id: id,
            title: title,
            body: body,
            fireDate: fireDate,
            taskId: taskId,
            withTaskActions: withTaskActions,
            urgent: urgent,
            alarmSound: alarmSound,
            categoryOverride: categoryOverride
        )
        let center = UNUserNotificationCenter.current()
        let request = makeRequest(from: item)
        syncQueue.async {
            center.removePendingNotificationRequests(withIdentifiers: [id])
            center.add(request, withCompletionHandler: nil)
        }
    }

    func replaceByPrefix(_ prefix: String, items: [NotificationItem]) {
        let center = UNUserNotificationCenter.current()
        syncQueue.async {
            let sem = DispatchSemaphore(value: 0)
            center.getPendingNotificationRequests { requests in
                let oldIds = requests
                    .map(\.identifier)
                    .filter { $0.hasPrefix(prefix) }
                if !oldIds.isEmpty {
                    center.removePendingNotificationRequests(withIdentifiers: oldIds)
                }
                for item in items {
                    let req = self.makeRequest(from: item)
                    center.add(req, withCompletionHandler: nil)
                }
                sem.signal()
            }
            _ = sem.wait(timeout: .now() + 5.0)
        }
    }

    func cancel(id: String) {
        let center = UNUserNotificationCenter.current()
        syncQueue.async {
            center.removePendingNotificationRequests(withIdentifiers: [id])
        }
    }

    func cancelByPrefix(_ prefix: String) {
        replaceByPrefix(prefix, items: [])
    }

    func cancelAll() {
        let center = UNUserNotificationCenter.current()
        syncQueue.async {
            center.removeAllPendingNotificationRequests()
        }
    }

    // Show banners even when app is in foreground, and play the loud speaker alarm for task-end hits.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        let reqId = notification.request.identifier
        if reqId.hasPrefix("task-end-") && !reqId.hasPrefix("task-end-warn-") {
            playAlarmSound()
        }
        completionHandler([.banner, .sound, .list])
    }

    // Handle action buttons tapped from the notification banner / lock screen.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        stopAlarmSound()
        let taskId = response.notification.request.content.userInfo["taskId"] as? String
        let mappedAction: String?
        switch response.actionIdentifier {
        case Self.actionToggleTimer:
            mappedAction = "toggle_timer"
        case Self.actionQueue:
            mappedAction = "return_queue"
        case Self.actionComplete:
            mappedAction = "complete"
        case Self.actionBreadcrumb:
            mappedAction = "quick_note"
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
