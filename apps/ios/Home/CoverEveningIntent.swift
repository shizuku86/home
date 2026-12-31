import AppIntents
import Foundation

/// The action the user's own automations in the Shortcuts app run at 22:00
/// and 23:00 (docs/evening.md 4). iOS starts the app for it even after it
/// was swiped away, which a notification cannot do. Its names are read when
/// the app is built, so they stand here and not in a .lang file.
struct CoverEveningIntent: AppIntent {
    static let title: LocalizedStringResource = "夜の画面を始める"
    static let description = IntentDescription(
        "22時から朝5時まで、夜のルーティンとおやすみが済むまでほかのアプリを使えなくします。")
    static let openAppWhenRun = false
    /// Runs on a locked device too.
    static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

    @MainActor
    func perform() async throws -> some IntentResult {
        await AppBridge.coverEvening()
        return .result()
    }
}
