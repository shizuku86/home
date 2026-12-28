# ChatGPT から追加（食事といつもの食べ物の受信箱）

2026-12-27。食事の記録は 2026-12-28 から。ChatGPT（自分で作る GPT のアクション）に話しかけたり、栄養成分表示の写真を見せたりするだけで、
食べたものを食事に記録したり、いつもの食べ物・飲み物（`docs/meals-api.md`）を登録したりできるようにする。手で入れる手間を省くため。

## 考え方

- **書き込むだけ。** ChatGPT に渡すのは書き込み専用の合言葉で、できるのは受信箱に食事か1品を入れることだけ。
  記録を読むことも、入れたものを読み返すこともできない。漏れても、ほかの記録は守られる。
- **サーバーは届いた瞬間に封をする。** 受け取った内容を、持ち主の受け取り用の公開鍵（`user_key.receiving_public`）で
  sealed box（libsodium の `crypto_box_seal`）にし、封をしたものだけを D1 に置く。開けられるのは持ち主の端末だけ。
  サーバーが平文を見るのは受け取った処理の間だけで、残さない。
- 送った内容（食べ物の名前・量・金額・栄養素）は、OpenAI と、受け取った処理の間の home のサーバーを通る。
  ChatGPT に話した時点で OpenAI には渡っているので、ここは避けられない。

## 流れ

1. 設定の「ChatGPT から追加」（`/settings/assistant`）で「新しい合言葉を作る」。合言葉（`hk_` と32バイトの乱数）は
   この1回だけ表示する。D1 には SHA-256 だけを置く（`inbox_token`、1人1つ）。作り直すと前のものは使えなくなり、
   「使えなくする」で消せる。どちらも確認のダイアログを出す。
2. GPT の「アクション」で `https://home.shizuku86.com/api/v1/drop/openapi.json` を取り込み、認証を「API キー」
   「Bearer」にして合言葉を貼る。指示に貼る文も同じ画面に置く。
3. GPT は `POST /api/v1/drop/foods`（`addFood`）で1品ずつ送る。中身は、いつもの食べ物と同じ
   `{name, quantity, unit, price?, ml?, nutrients?}`。上限も同じで、量・栄養素・金額はアプリの持つ桁に丸める。
   断るときは、直すべき項目を `issues` で返す（GPT が直して送り直せるように）。
   食べたものは `POST /api/v1/drop/meals`（`addMeal`）で1食ずつ送る（下の「食事」）。
4. サーバーは `{type: 'food', food, at}` か `{type: 'meal', meal, at}` を封をして `inbox_item` に置く（1人200件まで。1分に10件まで。合言葉を照合する前に、送り元の IP ごとにも1分に10件まで）。
5. 持ち主が食事かいつもの食べ物を読むとき（生活・食事・いつもの食べ物のページ、食事のダイアログ、AI に相談）、端末は受信箱を読み
   （`GET /api/v1/inbox/items`）、`Store.openSealed` で開け、受信箱の項目の id のまま、いつもの食べ物か食事に足して
   （`items.add` は同じ id なら何もしない。2つのタブが同時に移しても1つになる）、受信箱から消す
   （`DELETE /api/v1/inbox/items/{id}`）。ページには「ChatGPT から N 件追加しました。」「ChatGPT から食事を N 件記録しました。」と出す。
   - 開けないもの（鍵を作り直す前に封をしたもの）は残す。開けても食べ物として使えないものは消す。

## 食事（`addMeal`）

`{foods, daysAgo?, date?, note?, price?}`。`foods` は30品までで、いつもの食べ物と同じ欄を持つが、量と単位は省ける。

- **日付:** 何も言わなければ、サーバーが日本の今日にする（GPT は今日の日付を知らないことがあるため）。`daysAgo` は 0〜60、`date` は
  60日前から今日まで。外れた日付は、今日の日付を添えて断る（GPT が年を間違えたときに直せる）。決めた日は `recordedOn` で返す。
- **いつもの食べ物との照合は端末でする**（`apps/web/src/lib/food/inbox-meal.ts`）。GPT は一覧を読めないので、名前（全角半角・
  空白・大文字小文字は区別しない）が同じものがひとつだけあれば、省かれた量・金額・栄養素を補う。量は同じ単位のときだけ合わせる
  （50g で登録した納豆の「2パック」は、2g とも 100g とも決めず、そのまま残す）。同じ名前がいくつもあって決められないときは補わない。
- 量も金額も栄養素も分からないものは、品目にせず `content` に名前で書く。`note`（昼食など）も `content` に入れる。
- 食事の金額は `price`、なければ品目の合計。
- **古いタブ:** 食事に対応する前から開いているタブは、知らないものを受信箱から捨ててしまう。そのため種類を `inbox_item.kind` に置き、
  `GET /api/v1/inbox/items?meals=1` と言ったページにだけ食事を渡す。種類（食べ物か食事か）と届いた時刻は、サーバーにも見える。

GPT を作り直す必要はないが、URL の取り込み直しと、指示の貼り直しがいる。

## API

| メソッドとパス                    | 認証                         | 内容                                                  |
| --------------------------------- | ---------------------------- | ----------------------------------------------------- |
| `POST /api/v1/drop/foods`         | `Authorization: Bearer hk_…` | 1品を受信箱に入れる（201）                            |
| `POST /api/v1/drop/meals`         | `Authorization: Bearer hk_…` | 食事を受信箱に入れる（201）                           |
| `GET /api/v1/drop/openapi.json`   | なし                         | GPT が取り込む、`addFood` と `addMeal` だけの OpenAPI |
| `GET /api/v1/inbox/token`         | セッション                   | 合言葉を作った時刻（無ければ `null`）                 |
| `PUT /api/v1/inbox/token`         | セッション・Web アプリから   | 合言葉を作る（作り直す）                              |
| `DELETE /api/v1/inbox/token`      | セッション・Web アプリから   | 合言葉を使えなくする                                  |
| `GET /api/v1/inbox/items`         | セッション                   | 封をしたまま返す（食事は `?meals=1` のとき）          |
| `DELETE /api/v1/inbox/items/{id}` | セッション・Web アプリから   | 移したものを消す                                      |

コードは `apps/api/src/inbox/`（`seal-to.ts` は Workers の Web Crypto の X25519 と `@noble` で `crypto_box_seal` と同じ
バイト列を作る。テストで libsodium の `crypto_box_seal_open` で開けることを確かめている）と、
`apps/web/src/lib/food/food-inbox.ts`・`food-inbox-api.ts`・`inbox-token-api.ts`、
`apps/web/src/new-ui/settings/assistant-settings.tsx`。
