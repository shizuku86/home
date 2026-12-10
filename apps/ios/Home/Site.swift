import Foundation

/// The site the app shows: home.shizuku86.com, the same web app as in a
/// browser. The same rule as the Windows app (apps/windows/app/src/site.rs).
enum Site {
    /// Where the app opens.
    static let home = URL(string: "https://home.shizuku86.com/")!

    private static let host = "home.shizuku86.com"

    /// Where a page belongs. Only the site over https stays in the app, so a
    /// page of another site never runs where the app's own parts are.
    static func destination(of url: URL) -> Destination {
        switch url.scheme?.lowercased() {
        case "https" where url.host?.lowercased() == host && url.port == nil:
            return .inside
        case "https", "http":
            return .browser
        default:
            return .nowhere
        }
    }
}
