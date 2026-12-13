//! Why a request to the night restriction did not happen: the rules
//! refused it, the settings could not be used, or the service could not
//! be reached.

use home_restriction::Refusal;

#[derive(Debug, PartialEq, Eq)]
pub enum NightError {
    Refused(Refusal),
    /// Night settings that cannot be used.
    BadSettings,
    Unreachable,
}

impl From<NightError> for String {
    fn from(error: NightError) -> Self {
        error.text()
    }
}

impl NightError {
    /// What the restriction screen says.
    pub fn text(self) -> String {
        match self {
            Self::Refused(Refusal::NotAsleep) => "いまは制限中ではありません。".into(),
            Self::Refused(Refusal::TooEarly { from }) => {
                format!("おはようは {} から押せます。", from.format("%H:%M"))
            }
            Self::Refused(Refusal::Unlocking) => "緊急解除はもう申し込んであります。".into(),
            Self::Refused(Refusal::WrongPhrase) => {
                "入力した文が違います。表示どおりに入力してください。".into()
            }
            Self::BadSettings => "この夜の設定は使えません。".into(),
            Self::Unreachable => {
                "制限を受け持つサービスとつながりません。少し待ってからもう一度お試しください。"
                    .into()
            }
        }
    }
}
