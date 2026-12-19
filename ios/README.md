# Task Manager — iOS Wrapper (`.ipa`)

This folder contains a standalone SwiftUI + `WKWebView` iOS wrapper for the Goal-Driven Task Manager web app. It runs **separately and simultaneously** alongside the GitHub Pages deployment — the web app continues to deploy on `ubuntu-latest` while this workflow builds an unsigned `.ipa` on `macos-latest`.

## How It Works
- GitHub Actions workflow: `.github/workflows/build-ios-ipa.yml`
- Builds the web app (`npm run build` → `dist/`) and bundles it into `ios/App/www/`.
- Generates `TaskManager.xcodeproj` via [XcodeGen](https://github.com/yonaskolb/XcodeGen) from `project.yml`.
- Serves the Vite ES-module bundle over `app://localhost/` via `LocalSchemeHandler` so modules load cleanly offline and `localStorage` persists across app updates.
- Builds an unsigned `Release` `.ipa` (`TaskManager.ipa`) and uploads it as a GitHub Actions artifact.

## How to Install on iPhone
1. Open the repository on GitHub → **Actions** tab → latest **Build iOS IPA** run.
2. Under **Artifacts**, download **`TaskManager-iOS-IPA`** and unzip it to get `TaskManager.ipa`.
3. Sideload `TaskManager.ipa` onto your iPhone using:
   - **SideStore** (recommended, refreshes over Wi-Fi/WireGuard), or
   - **AltStore**, or
   - **Sideloadly** (Windows / macOS).
4. Once installed, open **Task Manager** and configure your GitHub Gist sync (same token/Gist ID) to stay in sync with the web app and Scriptable widget.

> **Note:** Unsigned IPAs require a free Apple ID to sign during sideloading (7-day refresh with AltStore/SideStore/Sideloadly) or a paid Apple Developer account (1 year / TestFlight).
