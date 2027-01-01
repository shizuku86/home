import DeviceActivity
import ManagedSettings

/// Run by iOS at the evening's hours, with the app closed or swiped away
/// (docs/evening.md 4): each hour shields the other apps in a store of its
/// own and frees only that when it ends (22:00's at 23:00, 23:00's at 5:00),
/// so neither leaves one behind nor ends the morning's. What is done already
/// it does not know: the app takes an hour back beforehand, or frees it
/// once it opens (`EveningSchedule`).
final class EveningMonitor: DeviceActivityMonitor {
    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        store(activity)?.shield.applicationCategories = .all()
    }

    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        store(activity)?.clearAllSettings()
    }

    private func store(_ activity: DeviceActivityName) -> ManagedSettingsStore? {
        EveningActivity(rawValue: activity.rawValue)
            .map { ManagedSettingsStore(named: .init($0.rawValue)) }
    }
}
