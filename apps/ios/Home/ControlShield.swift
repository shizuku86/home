import FamilyControls
import ManagedSettings

/// Holds this device with Screen Time (docs/device-control.md 4): while the
/// devices are held, every other app and website is shielded by iOS
/// itself. The permission is asked the first time it is needed; refused,
/// nothing is shielded.
@MainActor
final class ControlShield {
    private let store = ManagedSettingsStore(named: .init("control"))
    /// Whether the last hold read says held: a hold waiting for the
    /// permission shields only if it is still wanted when it comes.
    private var wanted = false
    private var asking = false

    /// Holds or frees the device to match the hold read from the server.
    func apply(_ state: ControlState?) {
        wanted = state?.controlled == true
        guard wanted else {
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
