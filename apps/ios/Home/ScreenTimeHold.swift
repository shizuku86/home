import FamilyControls
import Foundation
import ManagedSettings

/// One reason to shield this device with Screen Time, in a store of its own
/// (`control`, `night`): every other app and website is shielded by iOS
/// itself while any store holds. Whose state is followed, and the newest
/// one, is `ControlFollower`'s to decide, kept across launches (a
/// notification may wake the app alone). Screen Time's permission is asked
/// the first time it holds; refused, nothing is shielded.
@MainActor
final class ScreenTimeHold {
    private let name: String
    private let store: ManagedSettingsStore
    private let defaults = UserDefaults.standard
    /// Whether the last state taken says held: a hold waiting for the
    /// permission shields only if it is still wanted when it comes.
    private var wanted = false
    private var asking = false

    init(name: String) {
        self.name = name
        store = ManagedSettingsStore(named: .init(name))
    }

    /// The user followed (nil: signed out).
    var user: String? { follower.user }

    private var follower: ControlFollower {
        get {
            ControlFollower(
                user: defaults.string(forKey: "\(name).user"),
                newest: Int64(defaults.integer(forKey: "\(name).newest")))
        }
        set {
            defaults.set(newValue.user, forKey: "\(name).user")
            defaults.set(Int(newValue.newest), forKey: "\(name).newest")
        }
    }

    /// The state the page read for `user`.
    func read(_ state: ControlState, user: String) {
        var next = follower
        let step = next.read(state, user: user)
        follower = next
        run(step)
    }

    /// The state a notification told for `user`: only the signed-in user's.
    func told(_ state: ControlState, user: String) {
        var next = follower
        let step = next.told(state, user: user)
        follower = next
        run(step)
    }

    /// Signed out for sure: nothing is followed or shielded.
    func signOut() {
        var next = follower
        next.signOut()
        follower = next
        set(held: false)
    }

    private func run(_ step: ControlFollower.Step) {
        if case .set(let held) = step { set(held: held) }
    }

    private func set(held: Bool) {
        wanted = held
        guard held else {
            store.clearAllSettings()
            return
        }
        if AuthorizationCenter.shared.authorizationStatus == .approved {
            shield()
            return
        }
        guard !asking else { return }
        asking = true
        Task {
            defer { asking = false }
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            } catch {
                return
            }
            if wanted { shield() }
        }
    }

    private func shield() {
        store.shield.applicationCategories = .all()
        store.shield.webDomainCategories = .all()
    }
}
