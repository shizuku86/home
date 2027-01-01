import DeviceActivity
import Foundation
import ManagedSettings

/// Keeps the evening's hours registered with iOS, which runs the Monitor
/// extension at them (docs/evening.md 4). Told each time the page says how
/// the evening stands.
@MainActor
enum EveningSchedule {
    /// What to do about one of the hours.
    enum Step: Equatable { case stop, start, leave }
    /// `otherwise`: for another clock (abroad), to be registered anew.
    enum Registered: Equatable { case no, asNow, otherwise }

    /// `free`: until when an hour that comes shields nothing (ms). Within an
    /// hour nothing is registered: iOS would begin it at once, over an
    /// evening already done.
    nonisolated static func step(
        _ activity: EveningActivity, free: Int64?, registered: Registered, now: Date
    ) -> Step {
        let next = activity.next(after: now)
        if let free, Int64(next.start.timeIntervalSince1970 * 1000) < free {
            return registered == .no ? .leave : .stop
        }
        if registered == .asNow { return .leave }
        if next.inside { return registered == .otherwise ? .stop : .leave }
        return .start
    }

    /// The hours on this device's own clock.
    nonisolated static func components(
        _ activity: EveningActivity, now: Date, calendar: Calendar = .current
    ) -> (start: DateComponents, end: DateComponents) {
        let next = activity.next(after: now)
        return (
            calendar.dateComponents([.hour, .minute], from: next.start),
            calendar.dateComponents([.hour, .minute], from: next.end)
        )
    }

    /// Without Screen Time's permission iOS refuses; it is tried again the
    /// next time.
    static func update(free: Int64?, now: Date = Date()) {
        let center = DeviceActivityCenter()
        for activity in EveningActivity.allCases {
            let name = DeviceActivityName(activity.rawValue)
            let hours = components(activity, now: now)
            let kept = center.activities.contains(name) ? center.schedule(for: name) : nil
            let same =
                kept?.intervalStart.hour == hours.start.hour
                && kept?.intervalStart.minute == hours.start.minute
            let registered: Registered =
                !center.activities.contains(name) ? .no : same ? .asNow : .otherwise
            switch step(activity, free: free, registered: registered, now: now) {
            case .stop: center.stopMonitoring([name])
            case .start:
                try? center.startMonitoring(
                    name,
                    during: DeviceActivitySchedule(
                        intervalStart: hours.start, intervalEnd: hours.end, repeats: true))
            case .leave: break
            }
        }
    }

    /// Frees what the extension shields: the page, or おやすみ, has said how
    /// the evening stands, and the app's own stores hold what is to be held.
    static func release() {
        for activity in EveningActivity.allCases {
            ManagedSettingsStore(named: .init(activity.rawValue)).clearAllSettings()
        }
    }

    /// Signed out: no evening is kept.
    static func stop() {
        release()
        DeviceActivityCenter().stopMonitoring(
            EveningActivity.allCases.map { DeviceActivityName($0.rawValue) })
    }
}
