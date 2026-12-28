import UIKit

/// Apple's push service (docs/device-control.md 4 and 5): the app asks for
/// its device token at launch, and a notification of the devices' hold or
/// of おやすみ and おはよう, woken in the background, shields or frees this
/// device like the page does.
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
        // Any wake ends a shield that has run out.
        await MainActor.run {
            AppBridge.night.check()
            AppBridge.morning.check()
        }
        guard let user = info["user"] as? String else { return .noData }
        if let state = ControlState.read(info["control"]) {
            await MainActor.run { AppBridge.shield.applyPushed(state, user: user) }
            return .newData
        }
        if let press = SleepPress.read(info["sleep"]) {
            // The morning's shield first: no moment between the two.
            await MainActor.run {
                AppBridge.morning.applyPushed(press, user: user)
                AppBridge.night.applyPushed(press, user: user)
            }
            return .newData
        }
        return .noData
    }
}
