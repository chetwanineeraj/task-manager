import AppIntents
import Foundation
import WidgetKit

// MARK: - In-place interactive Widget Intents (iOS 17+, never opens the app!)

@available(iOS 17.0, *)
struct ToggleTimerIntent: AppIntent {
    static var title: LocalizedStringResource = "Start / Stop Active Task"
    static var description = IntentDescription("Starts or pauses the task timer directly from the widget.")

    @Parameter(title: "Task ID")
    var taskId: String

    init() { self.taskId = "" }
    init(taskId: String) { self.taskId = taskId }

    func perform() async throws -> some IntentResult {
        if !taskId.isEmpty {
            await GistClient.performTaskAction("toggle_timer", taskId: taskId)
        }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

@available(iOS 17.0, *)
struct ReturnQueueIntent: AppIntent {
    static var title: LocalizedStringResource = "Return Task to Queue"
    static var description = IntentDescription("Moves the active task back to the queue without opening the app.")

    @Parameter(title: "Task ID")
    var taskId: String

    init() { self.taskId = "" }
    init(taskId: String) { self.taskId = taskId }

    func perform() async throws -> some IntentResult {
        if !taskId.isEmpty {
            await GistClient.performTaskAction("return_queue", taskId: taskId)
        }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

@available(iOS 17.0, *)
struct ReturnInvIntent: AppIntent {
    static var title: LocalizedStringResource = "Return Task to Inventory"
    static var description = IntentDescription("Moves the active task back to Task Inventory without opening the app.")

    @Parameter(title: "Task ID")
    var taskId: String

    init() { self.taskId = "" }
    init(taskId: String) { self.taskId = taskId }

    func perform() async throws -> some IntentResult {
        if !taskId.isEmpty {
            await GistClient.performTaskAction("return_inv", taskId: taskId)
        }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

@available(iOS 17.0, *)
struct CompleteTaskIntent: AppIntent {
    static var title: LocalizedStringResource = "Complete Active Task"
    static var description = IntentDescription("Marks the active task completed directly from the widget.")

    @Parameter(title: "Task ID")
    var taskId: String

    init() { self.taskId = "" }
    init(taskId: String) { self.taskId = taskId }

    func perform() async throws -> some IntentResult {
        if !taskId.isEmpty {
            await GistClient.performTaskAction("complete", taskId: taskId)
        }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

@available(iOS 17.0, *)
struct RefreshWidgetIntent: AppIntent {
    static var title: LocalizedStringResource = "Refresh Task Manager Widgets"
    static var description = IntentDescription("Fetches the latest planner data from GitHub Gist.")

    func perform() async throws -> some IntentResult {
        _ = await GistClient.fetchSnapshot()
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

// MARK: - Quick Note Intent (pops native text/dictation prompt over Home Screen via Shortcuts / Action Button)

@available(iOS 17.0, *)
struct AddQuickNoteIntent: AppIntent {
    static var title: LocalizedStringResource = "Add Quick Note"
    static var description = IntentDescription("Saves a note auto-tagged with the active Task and Goal directly to GitHub Gist without opening the app.")

    @Parameter(title: "Note", requestValueDialog: "Write or dictate your note:")
    var noteText: String

    static var parameterSummary: some ParameterSummary {
        Summary("Save note \(\.$noteText) to Task Manager")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        await GistClient.addQuickNote(noteText)
        return .result(dialog: "Saved to Task Manager Notes!")
    }
}

@available(iOS 17.0, *)
struct TaskManagerAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AddQuickNoteIntent(),
            phrases: [
                "Add a note in \(.applicationName)",
                "Quick note in \(.applicationName)"
            ],
            shortTitle: "Quick Note",
            systemImageName: "square.and.pencil"
        )
    }
}
