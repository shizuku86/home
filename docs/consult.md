# AI に相談

生活のページ（`/life`）から開く `/life/consult` で、自分の記録をもとに AI へ相談できます。選べる AI は Claude（Claude API、`claude-opus-5-6`）と ChatGPT（OpenAI API、`gpt-6.2-sol`）です。

## 暗号化との関係

記録は暗号化したまま保存しており、サーバーは中身を読めません（[e2ee-design.md](e2ee-design.md)）。相談では、鍵の開いたブラウザが記録を読み、**利用者が選んだ分だけを文章にして**送ります。

- その文章と相談の内容は、暗号化されていない状態で API の Worker を通り、選んだ AI の会社に届きます。この分は、運営者にも読めない、という保証の外です。
- Worker は、送った文章・相談・答えを保存せず、ログにも書きません。失敗のログに書くのは、エラーの種類、HTTP の状態、エラーのコード（`insufficient_quota` など）だけです（AI の返すエラー文は、送った内容を含むことがあるため書きません）。
- 利用者を示すもの（ID・名前・メールアドレス）は AI に送りません。
- AI の会社での保管: Claude API は、このモデルでは 30 日の保管が条件です。OpenAI API は `store: false` で送り、不正利用の監視のためのログが最長 30 日残ります。どちらも、既定では学習に使われません。
- 使い始める前に、上のことを説明して同意を求めます。同意は端末とアカウントごとに `localStorage` に置き、いつでも取り消せます。

## 送る記録

`apps/web/src/lib/consult/consult-records.ts` が、選んだ種類（食事・自炊・体重・睡眠・朝の手順・掃除）と期間（今日までの 7・30・90 日）の文章を作ります。初めは何も選ばれていません。「送る記録を見る」に出るのは、送る文章そのものです。写真と自炊のレシピの本文は送りません。

40,000 文字を超えると送れません。勝手に切り詰めることはせず、期間か種類を減らしてもらいます。

相談を始めると、記録と AI は「新しい相談を始める」まで固定します。相談はそのページの中だけにあり、閉じると消えます。

## API

`/api/v1/consult`（ログインしている本人が、Web アプリから使うときだけ）

- `GET`: `{ services, left, limit }`。鍵の設定された AI と、今日あと何回相談できるか。`services` が空の間は、生活のページに入口を出しません。
- `POST`: `{ service, records, messages }`。答えは NDJSON で、書かれた順に `{ "type": "text", "text": … }`、最後に `{ "type": "end", "how": "done" | "cut" | "refused" | "failed" }`。

## 費用の上限

1 人 1 日 20 回、全員で 1 日 100 回までです（日本時間の 0 時に戻ります。`apps/api/src/consult/usage.ts`）。回数だけを `consult_usage` 表に置きます。AI が受け付けなかった相談は数えません。1 回に送れる文字数と、答えの長さにも上限があります。

金額そのものの上限は、AI の会社の管理画面でも設定してください。

## 設定

鍵は API の Worker の Secrets に置きます。片方だけでも使えます。

```bash
pnpm --filter @shizuku86/api exec wrangler secret put ANTHROPIC_API_KEY
pnpm --filter @shizuku86/api exec wrangler secret put OPENAI_API_KEY
```

ChatGPT や Claude の定額の契約は、この画面からは使えません。Claude は、ほかのサービスが定額の契約を経由させることを認めていません。ChatGPT は、手元で動くアプリか、審査を受けた提携先に限られます（2026-12-27 に確認）。
