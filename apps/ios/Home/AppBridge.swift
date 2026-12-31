import WebKit

/// The page's bridge to the app (`window.webkit.messageHandlers.home`):
/// only the site's own top page over https may send commands, and the app
/// answers each as the Windows app does. Nothing here lifts a restriction
/// the app holds on its own.
@MainActor
final class AppBridge: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "home"

    /// One each for the app: the page and the notifications hold the same
    /// way.
    static let shield = ControlShield()
    static let night = NightShield()
    static let morning = MorningShield()

    /// The evening's hour has come, told by the device itself: shields it
    /// unless the night does already. False: it could not.
    static func coverEvening(now: Date = Date()) async -> Bool {
        night.check(now: now)
        morning.check(now: now)
        guard !night.held, let evening = EveningHour.current(now) else { return true }
        return await morning.coverEvening(until: evening.until, now: now)
    }

    func userContentController(
        _ controller: WKUserContentController,
        didReceive message: WKScriptMessage
    ) async -> (Any?, String?) {
        guard AppBridge.trusts(message.frameInfo) else { return (nil, "refused") }
        switch AppCommand.read(message.body) {
        case .controlChanged(let state, let user):
            Self.shield.apply(state, user: user)
            // No covering screen here: nothing is asked to be freed.
            return (["release": NSNull()], nil)
        case .sleepChanged(let mark, let user):
            Self.night.apply(mark, user: user)
            return (["ok": true], nil)
        case .morningChanged(let state):
            Self.morning.apply(state)
            return (["ok": true], nil)
        case .pushToken:
            let token: Any = PushDevice.shared.token.map { $0 as Any } ?? NSNull()
            return (["token": token], nil)
        case nil:
            return (nil, "unknown command")
        }
    }

    /// The site itself, in the top frame, over https.
    static func trusts(_ frame: WKFrameInfo) -> Bool {
        let origin = frame.securityOrigin
        return frame.isMainFrame && trusts(scheme: origin.protocol, host: origin.host, port: origin.port)
    }

    nonisolated static func trusts(scheme: String, host: String, port: Int) -> Bool {
        var parts = URLComponents()
        parts.scheme = scheme
        parts.host = host
        if port != 0 { parts.port = port }
        guard let url = parts.url else { return false }
        return Site.destination(of: url) == .inside
    }
}
