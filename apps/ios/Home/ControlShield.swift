import FamilyControls
import ManagedSettings

/// Holds this device with Screen Time (docs/device-control.md 3): while the
/// devices are held, every other app and website is shielded by iOS
/// itself. The permission is asked the first time it is needed; refused,
/// nothing is shielded.
@MainActor
final class ControlShield {
    private let store = ManagedSettingsStore(named: .init("control"))
    private var asking = false

    /// Holds or frees the device to match the hold read from the server.
    func apply(_ state: ControlState?) {
        guard state?.controlled == true else {
            free()
            return
        }
        Task { await hold() }
    }

    private func hold() async {
        if AuthorizationCenter.shared.authorizationStatus != .approved {
            guard !asking else { return }
            asking = true
            defer { asking = false }
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            } catch {
                return
            }
        }
        store.shield.applicationCategories = .all()
        store.shield.webDomainCategories = .all()
    }

    private func free() {
        store.clearAllSettings()
    }
}
