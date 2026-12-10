import UIKit
import WebKit

/// Keeps the web view on the site: pages of other sites open in Safari, and
/// anything else opens nowhere. Frames inside a page (a captcha, for
/// example) are left to the page.
@MainActor
final class SiteNavigator: NSObject, WKNavigationDelegate, WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        decidePolicyFor action: WKNavigationAction
    ) async -> WKNavigationActionPolicy {
        guard action.targetFrame?.isMainFrame ?? true, let url = action.request.url else {
            return .allow
        }
        return stays(url) ? .allow : .cancel
    }

    /// A page asked for a new window: the site's own pages open in this
    /// view, others in Safari.
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url, stays(url) {
            webView.load(URLRequest(url: url))
        }
        return nil
    }

    private func stays(_ url: URL) -> Bool {
        switch Site.destination(of: url) {
        case .inside:
            return true
        case .browser:
            UIApplication.shared.open(url)
            return false
        case .nowhere:
            return false
        }
    }
}
