import UIKit

/// Apple's push service (docs/device-control.md 4): the app asks for its
/// device token at launch, and a notification of the devices' hold, woken
/// in the background, holds or frees this device like the page does.
final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        application.registerForRemoteNotifications()
        return true
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken token: Data
    ) {
        Task { @MainActor in
            PushDevice.shared.token = token.map { String(format: "%02x", $0) }.joined()
        }
    }

    func application(
        _ application: UIApplication,
        didReceiveRemoteNotification info: [AnyHashable: Any]
    ) async -> UIBackgroundFetchResult {
        guard
            let state = ControlState.read(info["control"]),
            let user = info["user"] as? String
        else { return .noData }
        await MainActor.run { AppBridge.shield.applyPushed(state, user: user) }
        return .newData
    }
}
