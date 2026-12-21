# 制御（スマホ・iPad・PC をまとめて使えなくする）

2026-12-21 に作り始めた。作者の集中と睡眠を妨げるものを、意志でなく仕組みで止めるための機能。
いまは試しで、「制御する」「解除する」の2つのボタンだけを持つ。夜の制限（`docs/windows-app-design.md`、
`docs/ios-app-design.md`）とは別の、覆う理由の1つとして載せる。

## 1. 決めたこと

- 画面は「制御する」「解除する」の2つのボタンだけ（Web の `/control`、Windows の覆う画面）。
  どちらのボタンも自分の役割だけを持ち、続けて押しても変わらない。
- 試しなので、「解除する」はどこでもすぐ押せる（待ち時間・入力・記録は無い）。
- iPhone・iPad へは、アプリが閉じていてもすぐ届くように Apple の通知（APNs）で知らせる（I2 以降）。

## 2. 状態の置き場所

- サーバーの `device_control`（利用者ごとに1行: `controlled`、`changed_at`）。API は `GET/PUT /api/v1/control`
  （書き込みは Web のページからだけ）。押すたびに `changed_at` が新しくなる（同じ値でも）。
  覆った画面の「解除する」は `ifChangedAt` を付け、その制御のままのときだけ外す（遅れて届いた解除が新しい「制御する」を消さない）。
- **暗号化しない理由**: 端末に知らせる（iPhone への通知に状態を載せる）ためにサーバーが読む必要がある。
  中身は「制御しているか」と時刻だけで、何をしたかの記録は含まない。README の表にも載せている。

## 3. 端末ごとの効き方

| 端末         | 知る方法                                                                                                                                                        | 覆い方                                                                             | 状態               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------ |
| Windows      | アプリの中の画面（Web）が 3 秒ごとに読んで渡す（`control_changed`）                                                                                             | すべての画面を覆う（夜の制限と同じ画面・見張り・キーの停止）                       | 済み               |
| iPhone・iPad | アプリを開いている間は、画面（Web）が 3 秒ごとに読んで渡す（`window.webkit.messageHandlers.home` の `control_changed`）。閉じている間は APNs の通知（これから） | スクリーンタイム（`ManagedSettingsStore` の shield。ほかのアプリとサイトをすべて） | 開いている間は済み |
| ブラウザ     | ページを開いたとき                                                                                                                                              | 覆わない（ボタンを押す場所）                                                       | 済み               |

- Windows の詳細は `docs/windows-app-design.md` 6.2。

## 4. iPhone・iPad

- **Family Controls の配布用の許可**: 2026-12-21 に Apple から下りた（アカウントに付く）。アプリの entitlements に
  `com.apple.developer.family-controls` を付け、許可（`.individual`）は最初に覆うときに求める。断られたら覆わない。
- **橋渡し**: `AppBridge.swift`（`WKScriptMessageHandlerWithReply`）。`https://home.shizuku86.com` のメインフレームからだけ受け付け、
  命令は `control_changed` だけ（`AppCommand.swift`）。覆った画面のボタンは無いので、答えの `release` はいつも `null`。
- **覆い方**: `ControlShield.swift` が名前付きの `ManagedSettingsStore`（`control`）に `applicationCategories = .all()` と
  `webDomainCategories = .all()` を置き、解除で消す。このアプリ自身が覆われるかは、実機で確かめる（覆われたら、ほかの端末の
  「解除する」か、設定アプリのスクリーンタイムで外せる）。
- **アプリが閉じているとき（APNs）**:
  - アプリは起動時に通知の印（デバイストークン）をもらい、画面（Web）が `push_token` で聞いて `PUT /api/v1/control/devices` で
    登録する（`push_device`。1 つの印は最後に登録した利用者のもの）。
  - サーバーは制御が変わるたびに、その利用者の端末へ通知を送る（`control-push.ts`。`apns-push-type: alert`、
    `content-available: 1`、`control: { controlled, changedAt }`）。鍵は API の Worker の秘密情報 `APNS_PRIVATE_KEY`・
    `APNS_KEY_ID`（持ち主が Cloudflare の管理画面で入れた）。無い環境（手元・試験・staging）では送らない。
    Apple が印を受け付けない（410、`BadDeviceToken`）と、その行を消す。
  - 通知は画面に「制御しています」などと出し、裏でアプリを起こす。アプリは `ControlShield` で覆う・外す（古い `changedAt` は捨てる）。
  - ログアウトが確かになると、アプリは通知に従うのをやめ、通知の印を返す（`unregisterForRemoteNotifications`）。
    ログアウトした端末が通知で覆われることはない。
  - **限界**: 利用者がアプリを上にスワイプして終了させていると、iOS は通知でアプリを起こさない（通知は出る）。
    これを越えるには、通知の拡張（Notification Service Extension）から覆う方法を実機で確かめる（次の段階）。
