# 食事・自炊記録

> **今の仕組み（2026-12-07〜）**: 記録はすべて暗号化して保存し、下の API はサーバーにはもうありません。
> 画面はこれと同じ形の要求を、ブラウザの中で暗号化した記録から答えます（`apps/web/src/lib/sealed-food.ts`）。
> サーバーにあるのは、暗号化したデータ（`/api/v1/sealed-items`）、その置き場所の記録
> （`/api/v1/spaces/{space}`）、暗号化した写真（`/api/v1/blobs/{id}`）だけです
> （[e2ee-design.md](e2ee-design.md) 5.1.7）。下の入力の決まりと応答の形は、ブラウザの中の処理の仕様です。

認証済みの利用者のみ使用できます。所有者はセッションから決定し、一覧・詳細・編集のすべてを利用者ごとに分離します。

| 操作           | 食事                                                 | 自炊                                                     |
| -------------- | ---------------------------------------------------- | -------------------------------------------------------- |
| 一覧・登録     | `GET /api/v1/meals`, `POST /api/v1/meals`            | `GET /api/v1/cooking`, `POST /api/v1/cooking`            |
| 詳細・部分編集 | `GET /api/v1/meals/{id}`, `PATCH /api/v1/meals/{id}` | `GET /api/v1/cooking/{id}`, `PATCH /api/v1/cooking/{id}` |

登録必須フィールドは `content`（食べた内容・料理名、1〜5000文字）、`amount`（整数円、0〜100000000）、`recordedOn`（実在する日付、YYYY-MM-DD）です。自炊はさらに `recipe`（1〜20000文字）と `timesEaten`（食べた回数、0〜100000の整数）が必須です。編集は変更するフィールドのみ送れます。

自炊レスポンスの `costPerMeal` は材料費 `amount / timesEaten` です。0回は `null`、画面では「未計算」と表示します。APIは丸めず、画面では小数第2位まで表示します。食事と自炊は独立した記録で、自動転記や費用の合算はしません。

一覧は日付降順、作成時刻降順、ID降順です。`limit`（1〜100、既定50）、`offset`（0〜1000000、既定0）でページを指定できます。未認証は401、不正入力は400、他利用者の記録を含む未検出は404です。OpenAPIにも公開しています。

Web の `/meals` はメインナビゲーション「食事・自炊」から開けます。食事／自炊の切替、登録、一覧、編集、再取得、ページ送りに対応します。

スキーマは `apps/api/src/db/meals-schema.ts`、マイグレーションは `apps/api/migrations/0008_parallel_norman_osborn.sql` です。既存の手順でD1マイグレーションを適用してから新しいAPIを使用します。開発用は `pnpm --filter @shizuku86/api db:migrate:local`、本番適用は別途運用時に実施します。

## 写真

食事・自炊の記録には、1件につき6枚まで写真を付けられます。写真はブラウザで暗号化してから、非公開の R2 バケット（`MEDIA`。本番 `shizuku86-home-media`、staging `shizuku86-home-media-staging`）に `PUT /api/v1/blobs/{id}` で置き、`GET` で持ち主にだけ返します。公開 URL はありません。下の表の形は、ブラウザの中の処理の仕様です。

| 操作 | エンドポイント                                                                               |
| ---- | -------------------------------------------------------------------------------------------- |
| 追加 | `POST /api/v1/meals/{id}/photos`、`POST /api/v1/cooking/{id}/photos`（本文は画像そのもの）   |
| 削除 | `DELETE /api/v1/meals/{id}/photos/{photoId}`、`DELETE /api/v1/cooking/{id}/photos/{photoId}` |
| 取得 | `GET /api/v1/photos/{photoId}`                                                               |

- 追加できるのは JPEG・PNG・WebP の5MBまで。種類は宣言ではなく先頭のバイトで判定し、それ以外（SVG など）は415で拒否します。7枚目は409、他人の記録は404です。
- 取得はセッションで持ち主を確かめてから返します。`Cache-Control: private, max-age=31536000, immutable` で、同じサイトの Web から表示できるように `Cross-Origin-Resource-Policy: same-site` を付けます（ほかの API は `same-origin`）。
- 一覧・詳細・編集の応答には `photos: [{ id, url }]` が入ります。
- Web では、写真を最大1600pxの WebP（または JPEG）に縮小してから送ります。追加・取り外しはフォームの「保存」で反映します。

テーブルは `record_photo`（`apps/api/src/db/meals-schema.ts`、migration `0027`）です。
