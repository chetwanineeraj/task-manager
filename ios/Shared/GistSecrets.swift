import Foundation

/// Placeholders only — never commit real credentials to Git.
/// GitHub Actions injects `TM_GIST_TOKEN` and `TM_GIST_ID` at build time
/// so the Widget Extension can sync directly with your private Gist even
/// when Sideloadly strips App Groups on free Apple IDs.
public enum GistSecrets {
    public static let token: String = ""
    public static let gistId: String = ""
    public static let filename: String = "planner-data.json"

    public static var isConfigured: Bool {
        !token.isEmpty && !gistId.isEmpty
    }
}
