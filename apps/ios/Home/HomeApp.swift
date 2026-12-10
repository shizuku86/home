import SwiftUI

/// The iOS and iPadOS app of home.shizuku86.com (docs/ios-app-design.md):
/// the site in the app. The night restriction comes later.
@main
struct HomeApp: App {
    var body: some Scene {
        WindowGroup {
            SiteView()
        }
    }
}
