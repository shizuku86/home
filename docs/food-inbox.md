# ChatGPT から追加（いつもの食べ物の受信箱）

2026-12-27。ChatGPT（自分で作る GPT のアクション）に話しかけたり、栄養成分表示の写真を見せたりするだけで、
いつもの食べ物・飲み物（`docs/meals-api.md`）を登録できるようにする。栄養素を手で入れる手間を省くため。

## 考え方

- **書き込むだけ。** ChatGPT に渡すのは書き込み専用の合言葉で、できるのは受信箱に1品入れることだけ。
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
4. サーバーは `{type: 'food', food, at}` を封をして `inbox_item` に置く（1人200件まで。1分に10件まで。合言葉を照合する前に、送り元の IP ごとにも1分に10件まで）。
5. 持ち主がいつもの食べ物を読むとき（いつもの食べ物のページ、食事のダイアログ）、端末は受信箱を読み
   （`GET /api/v1/inbox/items`）、`Store.openSealed` で開け、受信箱の項目の id のまま、いつもの食べ物に足して
   （`items.add` は同じ id なら何もしない。2つのタブが同時に移しても1つになる）、受信箱から消す
   （`DELETE /api/v1/inbox/items/{id}`）。ページには「ChatGPT から N 件追加しました。」と出す。
   - 開けないもの（鍵を作り直す前に封をしたもの）は残す。開けても食べ物として使えないものは消す。

## API

| メソッドとパス                    | 認証                         | 内容                                     |
| --------------------------------- | ---------------------------- | ---------------------------------------- |
| `POST /api/v1/drop/foods`         | `Authorization: Bearer hk_…` | 1品を受信箱に入れる（201）               |
| `GET /api/v1/drop/openapi.json`   | なし                         | GPT が取り込む、`addFood` だけの OpenAPI |
| `GET /api/v1/inbox/token`         | セッション                   | 合言葉を作った時刻（無ければ `null`）    |
| `PUT /api/v1/inbox/token`         | セッション・Web アプリから   | 合言葉を作る（作り直す）                 |
| `DELETE /api/v1/inbox/token`      | セッション・Web アプリから   | 合言葉を使えなくする                     |
| `GET /api/v1/inbox/items`         | セッション                   | 封をしたまま返す                         |
| `DELETE /api/v1/inbox/items/{id}` | セッション・Web アプリから   | 移したものを消す                         |

コードは `apps/api/src/inbox/`（`seal-to.ts` は Workers の Web Crypto の X25519 と `@noble` で `crypto_box_seal` と同じ
バイト列を作る。テストで libsodium の `crypto_box_seal_open` で開けることを確かめている）と、
`apps/web/src/lib/food/food-inbox.ts`・`food-inbox-api.ts`・`inbox-token-api.ts`、
`apps/web/src/new-ui/settings/assistant-settings.tsx`。
