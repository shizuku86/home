import SwiftUI
import WebKit

/// The site in a web view, as in Safari.
struct SiteView: UIViewRepresentable {
    func makeCoordinator() -> SiteNavigator {
        SiteNavigator()
    }

    /// Kept with the view: the page's commands (the devices' hold).
    @MainActor private static let bridge = AppBridge()

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        // The morning's videos play in the page, not over it.
        configuration.allowsInlineMediaPlayback = true
        configuration.userContentController.addScriptMessageHandler(
            Self.bridge, contentWorld: .page, name: AppBridge.name)
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        // Swipes are the site's own: up a level, to the menu at the home
        // (docs/new-ui.md), not back through what was seen.
        view.allowsBackForwardNavigationGestures = false
        // A page that fits the screen (the login) does not move when
        // pulled; a longer one still scrolls.
        view.scrollView.bounces = false
        view.load(URLRequest(url: Site.home))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}
