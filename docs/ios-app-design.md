# iOS・iPadOS アプリの設計

Windows アプリ（[windows-app-design.md](windows-app-design.md)）と同じ目的と規則を、iPhone と iPad に広げる。
Windows より先に進める（iPhone が主な端末のため。2026-12-10）。費用のかからない準備（10 節の I0）から始め、
実機で試せる段階になってから開発者登録をする（年額のため、使わない期間に払わない）。

## 1. 目的

- 夜は決めた時刻から、許可したアプリしか使えないようにする。このアプリでの操作（おやすみ・おはよう・緊急解除）は
  記録に残り、睡眠を見せているフォロワーにも見える。スクリーンタイムの仕組みから得た情報は端末の外に出さない（6 節）。
- アプリの中で本番の Web を開き、Web の全機能をそのまま使う。

## 2. 決定事項（2026-12-10）

| 項目       | 決定                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| 対象       | iPhone と iPad（1 本のアプリ）                                                                         |
| 作り方     | Swift（SwiftUI）。画面は WKWebView で本番の Web を開く。Expo は使わない（3 節）                        |
| 制限       | iOS のスクリーンタイムの仕組み（Family Controls・Managed Settings・Device Activity）を本人の許可で使う |
| 規則       | Windows と同じ（`crates/restriction` の規則を共有する。5 節）                                          |
| 開発者登録 | Apple Developer Program に登録する（年額の費用。持ち主が登録する）                                     |
| ビルド     | Mac は無い。GitHub Actions の macOS ランナーでビルドする（公開リポジトリなので費用なし）               |
| 配布       | TestFlight。自分の端末と、仲の良い人（外部テスター）に配る                                             |

## 3. 全体の構成

```
アプリ（SwiftUI）
├─ WKWebView: https://home.shizuku86.com（ログイン・記録・各機能）
├─ 橋渡し: Web ⇄ アプリ（Windows の 4 節と同じ命令）
├─ 規則: Rust の規則を Swift から呼ぶ（5 節）
└─ App Group（アプリと拡張で共有する状態・出来事）
拡張
├─ Device Activity Monitor: 決めた時刻に制限をかけ、緊急解除の終わりに戻す（アプリが閉じていても動く）
├─ Shield Configuration: 覆う画面の見た目（「おやすみ中です」と起床時刻）
└─ Shield Action: 覆う画面のボタン（アプリを開くよう案内するだけ）
```

- **Expo を使わない理由**: 制限に使う拡張は Swift でしか書けず、画面は Web が受け持つため、Expo を挟む利点が無い。
  README と `docs/architecture.md` の「iOS は Expo」はこの方針に改める。
- **Web の全機能**: Windows と同じく、本番の Web を開くだけにする。Origin は `https://home.shizuku86.com` のまま。
  ほかのサイトへのリンクは Safari で開く。
- **橋渡し**: `WKScriptMessageHandler` で、`https://home.shizuku86.com` のメインフレームからの呼び出しだけを受け付ける。
  命令は Windows と同じ `sleep_changed`（設計時の `sleepState`）・`scheduleChanged`・`pendingEvents`/`eventsSeen`。制限を弱めうる知らせ
  （おはよう、設定の変更）は、アプリが規則で確かめてから使う。Web から制限を直接外す命令は作らない。

## 4. 制限中の端末（許可したアプリだけ使える）

- iOS が覆う: `ManagedSettingsStore` の `shield.applicationCategories = .all(except: 許可したアプリ)` で、
  許可したアプリ以外を iOS 自身が「使えません」の画面で覆う。Web のサイトも同じく覆える（Safari の中）。
  Windows の「上に画面を出して見張る」より抜け道が少ない。電話と緊急通報はもともと覆われない。
- 許可するアプリは、iOS の選択画面（`FamilyActivityPicker`）で端末ごとに選ぶ。iOS はどのアプリかを
  アプリに教えない（中身の見えない印だけ）ので、選んだものは端末の中にだけ置く。
- このアプリ自身は常に許可する（おはよう・緊急解除・Web のため）。
- 時刻での開始: 曜日ごとの夜を `DeviceActivitySchedule` で登録し、始まりで Device Activity Monitor が覆う。
  アプリが閉じていても、端末を再起動しても iOS が動かす。予告は通知（就寝の 30 分前）で出す。
- おやすみ: アプリ（または Web で押したおやすみを読んだアプリ）がその場で覆う。
- おはよう: アプリの画面から。起床時刻より前は押せない（Windows と同じ）。
- 緊急解除: アプリの画面で文を入力し、待ち時間の後に覆いを外し、決めた分数の後に Device Activity Monitor が
  覆い直す。iOS の Device Activity の区間には最短の長さ（15 分）があるため、15 分より短い解除の扱いは I2 で確かめる。

## 5. 規則の共有

- 夜の数え方・おやすみ・おはよう・緊急解除・緩める設定の遅れは、Windows と同じ Rust のライブラリ
  `crates/restriction` を使う。同じ規則を 2 か所に書かないため、`crates/restriction-ffi` が UniFFI で Swift から
  呼べる形（`Night`）にし、`apps/ios/scripts/build-rust.sh` が iOS 用の静的ライブラリ（XCFramework）と Swift の
  橋渡しのコードを作る（生成物はリポジトリに入れない）。拡張にも同じものを入れる。
- `Night` は端末 1 台の状態と設定（規則のライブラリの `NightState`。Windows と共通）を持ち、`save` の JSON で起動をまたいで残す。時刻は端末の時計の現地時刻を
  文字列（`2026-12-10T23:15:00`）で渡し、設定と出来事は JSON（規則の serde と同じ形）で受け渡す。
- 拡張はメモリの上限が小さいため、拡張の中では規則の結果（次に覆う・外す時刻）を使うだけにし、計算はアプリで行って
  App Group に置く。

## 6. 記録（外したことを残す）

- **Apple の規約による線引き**: Apple Developer Program License Agreement（3.3.3(P)）は、Family Controls から
  得た端末・利用の情報を、本人とその端末の外へ出すことを認めていない。そこで、
  - 端末の外に出さないもの: スクリーンタイムの許可の状態、覆っているかどうか、選んだアプリ（印）、利用の情報。
    これらは端末の中で、本人に見せるだけにする。
  - 記録に書いて共有するもの: このアプリの画面で本人が行った操作（おやすみ・おはよう・緊急解除と入力した理由）と、
    「アプリが動いている」という印（Family Controls の状態は含めない）。サーバーから見てこの印が途絶えた区間は、
    Windows と同じく「記録が途絶えた区間あり」と出す。
  - 線引きが規約に合っているかは、I1 で Family Controls の申請をするときに確かめ、合わなければ共有をさらに狭める。

| 出来事                         | 見分け方                                           | 共有                       |
| ------------------------------ | -------------------------------------------------- | -------------------------- |
| おやすみ・おはよう             | アプリの画面からの操作                             | する                       |
| 緊急解除                       | アプリの画面からの操作（入力した理由も）           | する                       |
| 記録が途絶えた                 | サーバーから見て「アプリが動いている」印が途絶える | する                       |
| 時刻での制限の開始・終了       | 拡張の動き（App Group に置く）                     | しない                     |
| スクリーンタイムの許可が外れた | 次にアプリが動いたとき、許可の状態を確かめる       | しない（本人にだけ見せる） |

- **Windows より弱いところ**: 持ち主は、設定アプリでスクリーンタイムの許可を外したり、アプリを消したりできる。
  iOS ではこれを止められず、フォロワーに「許可が外れた」とは見せられない。iOS では裏で定期的に動き続けられない
  ので、「アプリが動いている」印の間隔も長くなる。
- 共有する出来事は App Group にため、画面（Web）が暗号化した記録として書く。ID・冪等・渡し直し（`eventsSeen`）は
  Windows の 7 節と同じ。

## 7. ログインと鍵

- ログイン・鍵の開け方は Web と同じ。WKWebView で Passkey を使うには、Associated Domains に Passkey の RP ID を
  使う。本番の RP ID は `shizuku86.com`（`apps/api/src/auth.ts`）なので、アプリに `webcredentials:shizuku86.com` を
  付け、`https://shizuku86.com/.well-known/apple-app-site-association` の `webcredentials.apps` にチーム ID と
  アプリの ID を載せる。画面の Origin は `home.shizuku86.com` のまま。
- 実装（2026-12-21）: `apps/ios/Home/Home.entitlements` に `webcredentials:shizuku86.com`。`shizuku86.com` は
  `apps/redirect`（Worker `shizuku86-domain-redirect`。`sizuku86.com` の転送と同じ Worker）が受け持ち、`/.well-known/apple-app-site-association` に
  `54V522KY3M.com.shizuku86.home` を返し、ほかのパスは `home.shizuku86.com` へ 308 で送る。独自ドメイン
  `shizuku86.com` は持ち主が Cloudflare の管理画面で Worker に付ける（デプロイのトークンにその権限が無いため）。
  これが無いあいだ、アプリの中の Passkey はすぐに失敗していた（iOS が許可を確かめられないため）。
- PRF（鍵を Passkey で開く仕組み）は iOS 18 から使えるため、対象は iOS・iPadOS 18 以降にする。I1 で、
  WKWebView の中で PRF の結果を受け取れることを確かめる。使えなければパスワードで開く。

## 8. 設定

- 就寝・起床の時刻、猶予、緊急解除の文・待ち時間・分数は、Windows と同じ睡眠の設定（全端末で共通）。
  緩める変更は 24 時間後に効く。
- 許可するアプリは端末ごと（4 節）。制限中は足せない。

## 9. ビルドと配布

- **Mac を使わない**: Xcode のプロジェクトは XcodeGen の `project.yml` から CI で作る（生成物は入れない）。
  ビルド・署名・TestFlight への送信は GitHub Actions の macOS ランナーで行う。
- **Xcode 27**（2027-01-01）: 2027 年 4 月から、Apple は Xcode 27 以降で作ったアプリだけを受け付ける（ITMS-90725）。送る版は
  `xcode-27` のランナーで作り、PR でも同じ環境で端末向けにビルドできることを確かめる。試験は `macos-latest` のまま
  （`xcode-27` のシミュレーターが止まる不具合があるため）。
- **署名**: App Store Connect の API キー（管理者の権限）で、Xcode の自動署名（`-allowProvisioningUpdates`）に任せる。
  同じ API キーを、archive・export では自動署名とプロビジョニングに、送信では App Store Connect の認証に使う。
  - Pull Request のビルドは署名せず、ビルドと試験だけを行い、秘密情報を使わない。
  - 署名・export・送信は 1 つの release ジョブにまとめ、`main` と手動の実行だけで、保護した environment の中で動かす。
    API キーは、そのジョブで `xcodebuild` を呼ぶステップの env にだけ渡す（`scripts/workflow-boundaries.mjs` の決まり）。
  - 秘密情報は API キー（キー ID・発行者 ID・`.p8`）だけで、持ち主がその environment の Secrets に入れる。
  - 実装（2026-12-21）: environment は `app-store`（`main` だけ）。Secrets は `APP_STORE_CONNECT_KEY`（`.p8` の中身）・
    `APP_STORE_CONNECT_KEY_ID`・`APP_STORE_CONNECT_ISSUER_ID`。`ios.yml` の release ジョブが `apps/ios/scripts/release.sh`
    を呼び、`.p8` を一時ファイルに書いて archive・export・送信（下）を行い、終わりに消す。ビルド番号はワークフローの実行番号。
    アプリは HTTPS しか使わない（暗号化はページの中で行う）ので、`ITSAppUsesNonExemptEncryption` を `NO` にし、
    送るたびの輸出規制の質問を省く。
  - archive は署名せずに作り（`CODE_SIGNING_ALLOWED=NO`）、そのあと `codesign` でローカル用の署名と entitlements
    （Family Controls・APNs・Associated Domains）を付ける（証明書は使わない）。署名しないままだと entitlements が無く、
    export でも付かなかった（ビルド 51）。export で Apple が持つ配布用の証明書（クラウド署名）で署名し直してフォルダーに
    書き出し、署名したアプリに entitlements があることを確かめてから、同じ API キーで `altool` で送る。ランナーは毎回
    新しいので、開発用の署名にすると実行のたびに開発用の証明書ができ、2026-12-21 に Apple の上限に達して送れなくなった
    （xcodebuild のローカル用の署名は iOS では使えない）。証明書は作らない（持ち主の決定）。
- **Family Controls の配布用の利用申請**: 開発用は登録だけで使えるが、TestFlight で配るには Apple に申請して
  承認を受ける必要がある。アプリと拡張の ID ごとに申請する。承認まで日数がかかるため、I1 の最初に出す。
- **TestFlight**: 自分は内部テスター。仲の良い人は外部テスターとして招く（各版の最初の配布に Beta App Review がある）。
- **試しの流れ**: Mac が無いので、手元の実機で試すのは CI のビルド → TestFlight → インストールになり、1 回に
  数十分かかる。規則は Rust の試験で、橋渡しと画面は Web の試験で先に確かめ、実機での試しを減らす。

## 10. 実装の段階

| 段階 | 内容                                                                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I0   | 費用のかからない準備: `apps/ios` の雛形（XcodeGen、WKWebView で本番の Web、署名せずに CI でビルドと試験）、Rust の規則を Swift から使う（UniFFI。CI で iOS 用にビルド）                          |
| I1   | 持ち主: 開発者登録、App Store Connect の API キー、Family Controls の申請。こちら: CI で署名して TestFlight に送る、Associated Domains（`shizuku86.com` の Worker）、実機で Passkey（PRF）の確認 |
| I2   | スクリーンタイムの許可、アプリの選択、時刻での制限、おやすみ・おはよう・緊急解除、覆う画面                                                                                                       |
| I3   | 記録と Web との橋渡し（Windows の W4 と共通）。Web へ渡すのは共有できる操作と「アプリが動いている」印だけ。許可が外れたことは端末の中で本人に見せるだけ（6 節）                                  |
| I4   | 仲の良い人への配布（外部テスター、Beta App Review）                                                                                                                                              |

## 11. まだ決めていないこと

（2026-12-21 に決めたこと: アプリの ID は `com.shizuku86.home`、App Store Connect の名前は「shizuku86 home」、
ホーム画面の表示は「shizuku86」（App Store Connect の名前とは別）、製品名から決まるバンドル名は「Shizuku86Home」（モジュール名は Home のまま）。バンドル名「Home」（ビルド 27）と表示名「home」（ビルド 34）は、ほかのアプリと重なり受け付けられなかった（ITMS-90129）。CI の swift ジョブが2つの名前を確かめる。）

- 15 分より短い緊急解除の扱い（4 節）。
- Family Controls の規約の線引き（6 節）が Apple の解釈と合っているか。
- 仲の良い人の端末でも同じ制限を使えるようにするか（各自のアカウントで、各自の睡眠の設定を使う形になる）。
