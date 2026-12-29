# ChatGPT から記録（食事といつもの食べ物の受信箱）

2026-12-28。ChatGPT に「今日の昼、納豆とご飯 150g を食べたから記録して」と話したり、栄養成分表示の写真を見せたりするだけで、
食べたものを食事に記録し、いつもの食べ物・飲み物（`docs/meals-api.md`）を登録できるようにする。

2026-12-27 にはカスタム GPT のアクションと書き込み専用の合言葉で作ったが、OpenAI は 2026-12-11 にカスタム GPT を終了していた
（[告知](https://help.openai.com/en/articles/20001519-custom-gpt-retirement-and-migration-faq)）。いまは MCP サーバーとしてつなぐ。
合言葉と `/api/v1/drop` は無くした。表 `inbox_token` は残っているが、使っていない。

## 考え方

- **書き込むだけ。** ChatGPT にできるのは、受信箱に食事か食べ物を入れることだけ。記録を読むことも、入れたものを読み返すこともできない。
- **つなげるのは ChatGPT だけ。** ChatGPT が公開している ID と戻り先をコードに書いてあり、ほかのアプリは登録できない。
- **サーバーは届いた瞬間に封をする。** 受け取った内容を、持ち主の受け取り用の公開鍵（`user_key.receiving_public`）で
  sealed box（libsodium の `crypto_box_seal`）にし、封をしたものだけを D1 に置く。開けられるのは持ち主の端末だけ。
  サーバーが平文を見るのは受け取った処理の間だけで、残さず、ログにも書かない。
- 送った内容は、OpenAI と、受け取った処理の間の home のサーバーを通る。ChatGPT に話した時点で OpenAI には渡っている。

## つなぐ（OAuth 2.1）

ChatGPT の[認証の決まり](https://developers.openai.com/plugins/build/auth)では、固定の鍵は使えず、OAuth がいる。
外部のアプリを受け入れる汎用の仕組みは要らないので、ChatGPT だけを相手にする小さなものを自分で持つ。

1. 持ち主が ChatGPT（Web 版）でカスタム MCP サーバーとして `https://home.shizuku86.com/api/v1/mcp` を足す。手順は設定の
   「ChatGPT から記録」（`/settings/assistant`）にある。
2. ChatGPT は `/.well-known/oauth-protected-resource`・`/.well-known/oauth-authorization-server` を読む（Web の Worker が
   API に渡す。`apps/web/src/server/handoff.ts`）。
3. ChatGPT が許可の画面 `/connect/chatgpt` を開く。ログイン中の持ち主が「許可する」を押すと、Web アプリからだけ受け付ける
   `POST /api/v1/assistant/answer` がコードを作り、ブラウザを ChatGPT に戻す。戻り先が ChatGPT でない要求には何も返さない。
4. ChatGPT は `POST /api/v1/assistant/token` でコードをトークンに換える。

ChatGPT は、つないだときのツールの一覧（名前・説明・項目）を使い続ける。変えたら本番に出したあと、持ち主が ChatGPT の「プラグイン」で接続を開いて
「更新」を押し、新しいチャットを始める（[手順](https://developers.openai.com/plugins/deploy/connect-chatgpt)）。

- PKCE（S256）は必須。戻すときは必ず `iss` を付ける（RFC 9207）。範囲は `food:write` だけ、対象は MCP の URL だけ。
- コードは5分・1回だけ。もう一度使われたら、写しを持つ人がいるとみなして接続ごと消す。
- アクセストークンは1時間。更新トークンは90日で、使うたびに替わる。替わったあとの古いものは、1分以内なら受け付け（答えが届かなかった
  ときのため）、前の答えのトークンを無効にして新しいものを渡す。有効な系統は常に1つで、無効にした方が使われるか、1分より後に
  古いものが使われたら、接続ごと消す。
- コードもトークンも乱数で、D1 には SHA-256 だけを置く（`assistant_grant`・`assistant_token`）。
- 接続は1人に1つ。つなぎ直すと前のものは切れる。設定の「接続を切る」ですべて使えなくなる。

## 記録する（MCP）

`POST /api/v1/mcp`。公式の `@modelcontextprotocol/server` を、状態を持たずに使う。道具は2つで、どちらも書き込みなので、
ChatGPT は送る前に持ち主に確かめる（会話の間だけ省ける）。使い分けは `instructions` と道具の説明に書いてある。
1分に10件まで、受信箱は1人200件まで。

- `add_usual_food`: いつもの食べ物と同じ `{name, quantity, unit, price?, ml?, nutrients?, nutrientSource?}`。上限も同じで、アプリの持つ桁に丸める。
- `record_meal`: `{foods, dishes?, mealKind, daysAgo?, date?, note?, price?}`。`dishes` は料理で、`{name, ingredients}` の並び。食材（`ingredients`）は `foods` と同じ形で、量が必須。食べ物は料理の食材も数えて30品まで（画面からは60品まで。料理ができる前から開いているタブは30品までしか取り込めず、超えると明細を失うため）。`mealKind`（どの食事か）は必須で、利用者が言わなければ ChatGPT が聞き返す。無いものは受け取らない。栄養素を付けるときは量も要る。

栄養素は170種類あるので、一つずつの説明は付けず、名前と単位の一覧だけを渡す（会話のたびに読まれるため）。
断るときは直すべき項目を返し、ChatGPT が直して送り直せるようにする。

### 栄養素は、記録のたびに調べてもらう

2026-12-28 の持ち主の決定。`instructions` と道具の説明で、ChatGPT に次を頼む（ChatGPT が必ず従うとは限らない）。

- 記憶に頼らず、毎回インターネットで調べる。商品や店の料理はメーカー・店のページ、それ以外は日本食品標準成分表など公の表を使う。
- 出典にある栄養素は、表示の5項目に限らず全部送る。量に合わせて換算する。出典に無いものは省き（0 ではない）、作らない。
- 出典の名前を `nutrientSource` に入れる。記録に残り、食事の「栄養素」で品目ごとに見られる。
- 食材を合わせた料理は `dishes` で、食材ごとに食べた分の量と栄養素を送る。中身を言われなければ、ふつうの材料にする。商品や店の料理で、全体の栄養素をメーカー・店が出しているものは、1品として `foods` に入れる。
- 量を言われなければ、ふつうの量にして `quantityAssumed` を付ける。写真のラベルや持ち主の言った値なら `nutrientsFromLabel` を付ける。

### 食事

- **日付:** 何も言わなければ、サーバーが日本の今日にする（AI は今日の日付を知らないことがあるため）。`daysAgo` は 0〜60、`date` は
  60日前から今日まで。外れた日付は、今日の日付を添えて断る。決めた日は答えで返す。
- **いつもの食べ物との照合は端末でする**（`apps/web/src/lib/food/inbox-meal.ts`）。ChatGPT は一覧を読めないので、名前（全角半角・
  空白・大文字小文字は区別しない）が同じものがひとつだけあれば、金額と栄養素を補う。`quantityAssumed` の量は、登録した量に置き換える。
  栄養素は「ラベル（`nutrientsFromLabel`）→ 登録した値 → 調べた値」の順に使い、調べた値は食べた量に換算して足りないものだけを埋める。量は同じ単位のときだけ合わせる
  （50g で登録した納豆の「2パック」は、2g とも 100g とも決めず、そのまま残す）。同じ名前がいくつもあって決められないときは補わない。
- **料理:** サーバーは `dishes` をほどき、食材に料理の名前（`dish`）を付けて `foods` に並べてから封をする。料理ができる前から開いているタブは
  `dish` を知らないが、食材は食べ物として残る。食材に付いた `quantityAssumed` は捨てる（登録した量は、そのまま食べるときの量なので使わない）。
- 量も金額も栄養素も分からないものは、品目にせず `content` に名前で書く。`note` も `content` に入れる。どの食事か（昼食など）は `mealKind` で受け取る。
- 食事の金額は `price`、なければ品目の合計。

## 端末が取り込む

持ち主が食事かいつもの食べ物を読むとき（生活・食事・いつもの食べ物のページ、食事のダイアログ、AI に相談）、端末は受信箱を読み
（`GET /api/v1/inbox/items?meals=1`）、`Store.openSealed` で開け、受信箱の項目の id のまま記録に足して（同じ id なら何もしない。
2つのタブが同時に移しても1つになる）、受信箱から消す（`DELETE /api/v1/inbox/items/{id}`）。

- 開けないもの（鍵を作り直す前に封をしたもの）は残す。開けても記録として使えないものは消す。
- **古いタブ:** 食事に対応する前から開いているタブは、知らないものを捨ててしまう。そのため種類を `inbox_item.kind` に置き、
  `?meals=1` と言ったページにだけ食事を渡す。種類（食べ物か食事か）と届いた時刻は、サーバーにも見える。

## API

| メソッドとパス                                | 認証                       | 内容                                  |
| --------------------------------------------- | -------------------------- | ------------------------------------- |
| `/api/v1/mcp`                                 | `Authorization: Bearer`    | MCP サーバー                          |
| `GET /.well-known/oauth-protected-resource`   | なし                       | つなぎ先の説明（RFC 9728）            |
| `GET /.well-known/oauth-authorization-server` | なし                       | 許可の仕組みの説明（RFC 8414）        |
| `POST /api/v1/assistant/token`                | コードか更新トークン       | トークンを渡す                        |
| `GET /api/v1/assistant`                       | セッション                 | つないだ時刻（無ければ `null`）と URL |
| `POST /api/v1/assistant/answer`               | セッション・Web アプリから | 許可する・しない                      |
| `DELETE /api/v1/assistant`                    | セッション・Web アプリから | 接続を切る                            |
| `GET /api/v1/inbox/items`                     | セッション                 | 封をしたまま返す                      |
| `DELETE /api/v1/inbox/items/{id}`             | セッション・Web アプリから | 移したものを消す                      |

コードは `apps/api/src/assistant/`・`apps/api/src/inbox/`（`seal-to.ts` は Workers の Web Crypto の X25519 と `@noble` で
`crypto_box_seal` と同じバイト列を作る）と、`apps/web/src/lib/food/food-inbox.ts`・`inbox-meal.ts`、
`apps/web/src/lib/assistant/`、`apps/web/src/new-ui/assistant/`。
