import ManagedSettings
import ManagedSettingsUI
import UIKit

/// The screen iOS shows over a shielded app, in the blue of the app's own
/// covering screens (`.n-blue`, apps/web/src/new-ui/new-ui.css).
final class ShieldScreen: ShieldConfigurationDataSource {
    override func configuration(shielding application: Application) -> ShieldConfiguration {
        screen()
    }

    override func configuration(
        shielding application: Application, in category: ActivityCategory
    ) -> ShieldConfiguration {
        screen()
    }

    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
        screen()
    }

    override func configuration(
        shielding webDomain: WebDomain, in category: ActivityCategory
    ) -> ShieldConfiguration {
        screen()
    }

    private func screen() -> ShieldConfiguration {
        let text = ShieldText.of(
            control: shields("control"), night: shields("night"), routine: shields("morning"),
            now: Date())
        let ink = UIColor(red: 0xEE / 255, green: 0xF1 / 255, blue: 0xFB / 255, alpha: 1)
        let blue = UIColor(red: 0x1E / 255, green: 0x29 / 255, blue: 0x52 / 255, alpha: 1)
        return ShieldConfiguration(
            backgroundColor: blue,
            icon: UIImage(systemName: "moon.fill")?
                .withTintColor(
                    UIColor(red: 0xFA / 255, green: 0xD6 / 255, blue: 0x78 / 255, alpha: 1),
                    renderingMode: .alwaysOriginal),
            title: .init(text: text.title, color: ink),
            subtitle: .init(
                text: text.subtitle,
                color: UIColor(red: 0xB9 / 255, green: 0xC1 / 255, blue: 0xDD / 255, alpha: 1)),
            primaryButtonLabel: .init(text: "閉じる", color: blue),
            primaryButtonBackgroundColor: ink)
    }

    private func shields(_ store: String) -> Bool {
        ManagedSettingsStore(named: .init(store)).shield.applicationCategories != nil
    }
}
