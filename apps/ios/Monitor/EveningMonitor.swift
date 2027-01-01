import DeviceActivity
import ManagedSettings

/// Run by iOS at the evening's hours, with the app closed or swiped away
/// (docs/evening.md 4): shields the other apps in the `morning` store, the
/// one the app's own `MorningShield` uses, so the app frees them as ever
/// once the evening is done. What is done already it does not know: the app
/// takes an hour back beforehand (`EveningSchedule`).
final class EveningMonitor: DeviceActivityMonitor {
    private let store = ManagedSettingsStore(named: .init("morning"))

    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        guard EveningActivity(rawValue: activity.rawValue) != nil else { return }
        store.shield.applicationCategories = .all()
    }

    /// 5:00: the phone is let go, done or not. 22:00's runs on into 23:00's.
    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        guard EveningActivity(rawValue: activity.rawValue) == .bed else { return }
        store.clearAllSettings()
    }
}
