import SwiftUI

/// The iOS and iPadOS app of home.shizuku86.com (docs/ios-app-design.md):
/// the site in the app, and the Screen Time shields of the devices' hold
/// and of the night (docs/device-control.md).
@main
struct HomeApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            SiteView()
        }
        .onChange(of: phase) { _, now in
            // A shield left after its time (the night's 12 hours, the
            // morning's 3) ends when the app opens.
            if now == .active {
                AppBridge.night.check()
                AppBridge.morning.check()
            }
        }
    }
}
