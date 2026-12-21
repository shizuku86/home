import SwiftUI
import WebKit

/// The site in a web view, as in Safari.
struct SiteView: UIViewRepresentable {
    func makeCoordinator() -> SiteNavigator {
        SiteNavigator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        // A page that fits the screen (the login) does not move when
        // pulled; a longer one still scrolls.
        view.scrollView.bounces = false
        view.load(URLRequest(url: Site.home))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}
