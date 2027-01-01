import Foundation

/// What the shield over another app says: why it cannot be used now, by
/// the stores that shield (`ScreenTimeHold`). Its words are read when the
/// extension runs on its own, so they stand here and not in a .lang file.
/// Shared so that the app's tests reach it.
struct ShieldText: Equatable {
    let title: String
    let subtitle: String

    static func of(control: Bool, night: Bool, routine: Bool, now: Date) -> ShieldText {
        if control {
            return ShieldText(title: "制御しています", subtitle: "ほかのアプリは使えません。")
        }
        if night {
            return ShieldText(
                title: "おやすみなさい", subtitle: "起きたら shizuku86 を開いて、おはようを押してください。")
        }
        let open = "shizuku86 を開いて進めてください。"
        if EveningActivity.bed.next(after: now).inside {
            return ShieldText(title: "寝る時間です", subtitle: "shizuku86 を開いて、おやすみまで進めてください。")
        }
        if EveningActivity.lights.next(after: now).inside {
            return ShieldText(title: "夜のルーティンの時間です", subtitle: open)
        }
        return ShieldText(title: routine ? "朝のルーティンの時間です" : "いまは使えません", subtitle: open)
    }
}
