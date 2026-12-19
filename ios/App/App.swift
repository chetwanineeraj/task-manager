import SwiftUI

@main
struct TaskManagerApp: App {
    init() {
        NotificationManager.shared.configure()
        NotificationManager.shared.requestPermission()
    }

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(UIColor.systemBackground)
                    .ignoresSafeArea()
                TaskManagerWebView()
            }
            .onOpenURL { url in
                guard url.scheme == "taskmanager" else { return }
                let comps = URLComponents(url: url, resolvingAgainstBaseURL: false)
                let items = comps?.queryItems ?? []
                let action = items.first(where: { $0.name == "type" })?.value ?? ""
                let taskId = items.first(where: { $0.name == "taskId" })?.value
                if !action.isEmpty {
                    SharedStore.savePendingAction(PendingNativeAction(action: action, taskId: taskId))
                    NotificationCenter.default.post(name: .taskManagerNativeAction, object: nil)
                }
            }
        }
    }
}

extension Notification.Name {
    static let taskManagerNativeAction = Notification.Name("taskManagerNativeAction")
}
