//! What the screen says when the rules refuse.

use home_restriction::Refusal;

pub fn refusal_text(refusal: Refusal) -> String {
    match refusal {
        Refusal::NotAsleep => "いまは制限中ではありません。".into(),
        Refusal::TooEarly { from } => format!("おはようは {} から押せます。", from.format("%H:%M")),
        Refusal::Unlocking => "緊急解除はもう申し込んであります。".into(),
        Refusal::WrongPhrase => "入力した文が違います。表示どおりに入力してください。".into(),
    }
}
