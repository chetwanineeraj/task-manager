import SwiftUI

@main
struct TaskManagerApp: App {
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(UIColor.systemBackground)
                    .ignoresSafeArea()
                TaskManagerWebView()
            }
        }
    }
}
