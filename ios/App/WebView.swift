import SwiftUI
import UIKit
import WebKit
import WidgetKit

/// Serves the bundled Vite `www/` build over a custom `app://localhost/` scheme
/// so ES modules (`<script type="module">`) load cleanly without `file://` CORS errors
/// and `localStorage` persists across app updates on a fixed origin.
final class LocalSchemeHandler: NSObject, WKURLSchemeHandler {
    private let wwwRoot: URL?

    override init() {
        self.wwwRoot = Bundle.main.resourceURL?.appendingPathComponent("www", isDirectory: true)
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let root = wwwRoot, let requestURL = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist))
            return
        }

        var relPath = requestURL.path
        if relPath.hasPrefix("/") {
            relPath.removeFirst()
        }

        var fileURL = relPath.isEmpty
            ? root.appendingPathComponent("index.html")
            : root.appendingPathComponent(relPath)

        // SPA fallback: route unknown non-file paths back to index.html
        let fm = FileManager.default
        if !fm.fileExists(atPath: fileURL.path) {
            if fileURL.pathExtension.isEmpty {
                fileURL = root.appendingPathComponent("index.html")
            } else {
                let response = HTTPURLResponse(
                    url: requestURL,
                    statusCode: 404,
                    httpVersion: "HTTP/1.1",
                    headerFields: ["Content-Type": "text/plain"]
                )!
                urlSchemeTask.didReceive(response)
                urlSchemeTask.didFinish()
                return
            }
        }

        do {
            let data = try Data(contentsOf: fileURL)
            let mime = Self.mimeType(for: fileURL.pathExtension.lowercased())
            let headers = [
                "Content-Type": mime,
                "Content-Length": String(data.count),
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "no-cache"
            ]
            let response = HTTPURLResponse(
                url: requestURL,
                statusCode: 200,
                httpVersion: "HTTP/1.1",
                headerFields: headers
            )!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        } catch {
            urlSchemeTask.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private static func mimeType(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs", "cjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "ttf": return "font/ttf"
        case "map": return "application/json"
        default: return "application/octet-stream"
        }
    }
}

struct TaskManagerWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(LocalSchemeHandler(), forURLScheme: "app")

        let contentController = config.userContentController
        contentController.add(context.coordinator, name: "taskManager")

        let markerScript = WKUserScript(
            source: "window.__IS_NATIVE_IOS_APP__ = true;",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        contentController.addUserScript(markerScript)

        let prefs = WKWebpagePreferences()
        prefs.allowsContentJavaScript = true
        config.defaultWebpagePreferences = prefs

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.scrollView.bounces = true
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear

        context.coordinator.attach(webView: webView)

        if let startURL = URL(string: "https://chetwanineeraj.github.io/task-manager/") {
            webView.load(URLRequest(url: startURL, cachePolicy: .reloadRevalidatingCacheData, timeoutInterval: 30))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        private weak var webView: WKWebView?
        private var observers: [NSObjectProtocol] = []

        func attach(webView: WKWebView) {
            self.webView = webView

            NotificationManager.shared.onAction = { [weak self] action, taskId in
                DispatchQueue.main.async {
                    self?.dispatchActionToJS(action: action, taskId: taskId)
                }
            }

            let deepLinkObs = NotificationCenter.default.addObserver(
                forName: .taskManagerNativeAction,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.flushPendingAction()
            }
            let activeObs = NotificationCenter.default.addObserver(
                forName: UIApplication.didBecomeActiveNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.flushPendingAction()
            }
            observers = [deepLinkObs, activeObs]
        }

        deinit {
            for obs in observers {
                NotificationCenter.default.removeObserver(obs)
            }
        }

        // Handle messages posted from JS: window.webkit.messageHandlers.taskManager.postMessage(...)
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any],
                  let type = body["type"] as? String else { return }

            switch type {
            case "syncSnapshot":
                handleSyncSnapshot(body["payload"] as? [String: Any])
            case "endLiveActivity":
                LiveActivityManager.shared.endAll()
            case "requestNotificationPermission":
                NotificationManager.shared.requestPermission()
            case "scheduleNotification":
                handleScheduleNotification(body["payload"] as? [String: Any])
            case "replaceNotificationsByPrefix":
                handleReplaceNotificationsByPrefix(body["payload"] as? [String: Any])
            case "cancelNotification":
                if let id = (body["payload"] as? [String: Any])?["id"] as? String {
                    NotificationManager.shared.cancel(id: id)
                }
            case "cancelNotificationsByPrefix":
                if let prefix = (body["payload"] as? [String: Any])?["prefix"] as? String {
                    NotificationManager.shared.cancelByPrefix(prefix)
                }
            case "cancelAllNotifications":
                NotificationManager.shared.cancelAll()
            case "playAlarmSound":
                NotificationManager.shared.playAlarmSound()
            case "stopAlarmSound":
                NotificationManager.shared.stopAlarmSound()
            default:
                break
            }
        }

        private func handleSyncSnapshot(_ payload: [String: Any]?) {
            guard let p = payload else { return }
            let rawGoals = (p["topMonthlyGoals"] as? [[String: Any]]) ?? []
            let topGoals: [MonthlyGoalSnapshot] = rawGoals.compactMap { g in
                guard let label = g["label"] as? String else { return nil }
                let count = (g["count"] as? Int) ?? Int((g["count"] as? Double) ?? 0)
                let minutes = (g["minutes"] as? Int) ?? Int((g["minutes"] as? Double) ?? 0)
                return MonthlyGoalSnapshot(label: label, count: count, minutes: minutes)
            }
            let snapshot = WidgetSnapshot(
                taskId: p["taskId"] as? String,
                title: (p["title"] as? String) ?? "All queued tasks completed!",
                shadowTitle: p["shadowTitle"] as? String,
                goalName: p["goalName"] as? String,
                isRunning: (p["isRunning"] as? Bool) ?? false,
                timerStartedAtIso: p["timerStartedAtIso"] as? String,
                accumulatedSeconds: (p["accumulatedSeconds"] as? Int) ?? 0,
                estimatedMinutes: (p["estimatedMinutes"] as? Int) ?? 0,
                prevTitle: p["prevTitle"] as? String,
                nextTitle: p["nextTitle"] as? String,
                endedEvents: (p["endedEvents"] as? Int) ?? 0,
                dueEvents: (p["dueEvents"] as? Int) ?? 0,
                nextEvents: (p["nextEvents"] as? Int) ?? 0,
                invGoals: (p["invGoals"] as? Int) ?? 0,
                invTasks: (p["invTasks"] as? Int) ?? 0,
                invHours: (p["invHours"] as? String) ?? "0.0",
                topMonthlyGoals: topGoals,
                updatedAt: Date()
            )
            SharedStore.saveSnapshot(snapshot)
            WidgetCenter.shared.reloadAllTimelines()
            LiveActivityManager.shared.sync(snapshot: snapshot)
        }

        private func parseIsoDate(_ iso: String) -> Date? {
            let f1 = ISO8601DateFormatter()
            f1.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            return f1.date(from: iso) ?? ISO8601DateFormatter().date(from: iso)
        }

        private func handleScheduleNotification(_ payload: [String: Any]?) {
            guard let p = payload,
                  let id = p["id"] as? String,
                  let title = p["title"] as? String,
                  let body = p["body"] as? String,
                  let fireAtIso = p["fireAtIso"] as? String,
                  let date = parseIsoDate(fireAtIso) else { return }

            NotificationManager.shared.schedule(
                id: id,
                title: title,
                body: body,
                fireDate: date,
                taskId: p["taskId"] as? String,
                withTaskActions: (p["withTaskActions"] as? Bool) ?? true,
                urgent: (p["urgent"] as? Bool) ?? false,
                alarmSound: (p["alarmSound"] as? Bool) ?? false,
                categoryOverride: p["category"] as? String
            )
        }

        private func handleReplaceNotificationsByPrefix(_ payload: [String: Any]?) {
            guard let p = payload,
                  let prefix = p["prefix"] as? String else { return }
            let rawItems = (p["items"] as? [[String: Any]]) ?? []
            var items: [NotificationManager.NotificationItem] = []
            for item in rawItems {
                guard let id = item["id"] as? String,
                      let title = item["title"] as? String,
                      let body = item["body"] as? String,
                      let fireAtIso = item["fireAtIso"] as? String,
                      let date = parseIsoDate(fireAtIso) else { continue }
                items.append(
                    NotificationManager.NotificationItem(
                        id: id,
                        title: title,
                        body: body,
                        fireDate: date,
                        taskId: item["taskId"] as? String,
                        withTaskActions: (item["withTaskActions"] as? Bool) ?? true,
                        urgent: (item["urgent"] as? Bool) ?? false,
                        alarmSound: (item["alarmSound"] as? Bool) ?? false,
                        categoryOverride: item["category"] as? String
                    )
                )
            }
            NotificationManager.shared.replaceByPrefix(prefix, items: items)
        }

        private func flushPendingAction() {
            guard let pending = SharedStore.consumePendingAction() else { return }
            dispatchActionToJS(action: pending.action, taskId: pending.taskId)
        }

        private func dispatchActionToJS(action: String, taskId: String?) {
            guard let webView = webView else {
                SharedStore.savePendingAction(PendingNativeAction(action: action, taskId: taskId))
                return
            }
            let obj: [String: Any] = [
                "action": action,
                "taskId": taskId ?? ""
            ]
            guard let data = try? JSONSerialization.data(withJSONObject: obj),
                  let json = String(data: data, encoding: .utf8) else { return }
            let js = "if (window.__handleNativeAction) { window.__handleNativeAction(\(json)); }"
            webView.evaluateJavaScript(js, completionHandler: nil)
        }

        // Flush any queued widget/notification action after initial page load,
        // and ensure notification permission prompt is requested once the window is visible.
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            NotificationManager.shared.requestPermission()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
                self?.flushPendingAction()
            }
        }

        // Open external tapped links in Safari / corresponding iOS app.
        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }

            if url.scheme == "app" || url.scheme == "about" || url.scheme == "data" || url.scheme == "blob" || url.host == "chetwanineeraj.github.io" {
                decisionHandler(.allow)
                return
            }

            if navigationAction.navigationType == .linkActivated {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
                decisionHandler(.cancel)
                return
            }

            decisionHandler(.allow)
        }

        // Handle target="_blank" links cleanly.
        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = navigationAction.request.url {
                if url.scheme == "app" || url.host == "chetwanineeraj.github.io" {
                    webView.load(URLRequest(url: url))
                } else {
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                }
            }
            return nil
        }

        // JS alert()
        func webView(
            _ webView: WKWebView,
            runJavaScriptAlertPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping () -> Void
        ) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            if let vc = topViewController() {
                vc.present(alert, animated: true)
            } else {
                completionHandler()
            }
        }

        // JS confirm()
        func webView(
            _ webView: WKWebView,
            runJavaScriptConfirmPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping (Bool) -> Void
        ) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            if let vc = topViewController() {
                vc.present(alert, animated: true)
            } else {
                completionHandler(false)
            }
        }

        // JS prompt()
        func webView(
            _ webView: WKWebView,
            runJavaScriptTextInputPanelWithMessage prompt: String,
            defaultText: String?,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping (String?) -> Void
        ) {
            let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            alert.addTextField { tf in tf.text = defaultText }
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
                completionHandler(alert.textFields?.first?.text)
            })
            if let vc = topViewController() {
                vc.present(alert, animated: true)
            } else {
                completionHandler(nil)
            }
        }

        private func topViewController() -> UIViewController? {
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            let window = scenes.first(where: { $0.activationState == .foregroundActive })?.windows.first(where: { $0.isKeyWindow })
                ?? scenes.first?.windows.first
            var vc = window?.rootViewController
            while let presented = vc?.presentedViewController {
                vc = presented
            }
            return vc
        }
    }
}
