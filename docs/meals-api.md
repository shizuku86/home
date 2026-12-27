# 食事・自炊記録

> **今の仕組み（2026-12-07〜）**: 記録はすべて暗号化して保存し、サーバーに API はありません。画面は
> ブラウザの中の関数（`apps/web/src/lib/sealed-food.ts`）を直接呼び、暗号化した記録を読み書きします
> （2026-12-21 まではこの文書の元の HTTP API と同じ形の要求を送っていました）。サーバーにあるのは、暗号化した
> データ（`/api/v1/sealed-items`）、その置き場所の記録（`/api/v1/spaces/{space}`）、暗号化した写真
> （`/api/v1/blobs/{id}`）だけです（[e2ee-design.md](e2ee-design.md) 5.1.7）。下の入力の決まりは、その関数の仕様です。
> 決まりに合わない入力や見つからない記録は、画面に出す文言つきで拒否します（`RecordRefused`）。

画面は `apps/web/src/lib/sealed-food.ts` の関数を直接呼びます（サーバーには届きません）。記録は本人の暗号化した範囲にだけあります。`kind` は食事なら `meals`、自炊なら `cooking` です。

| 関数                      | 用途                   |
| ------------------------- | ---------------------- |
| `list(kind, page)`        | 一覧                   |
| `create(kind, input)`     | 登録                   |
| `update(kind, id, input)` | 指定フィールドだけ変更 |

登録必須フィールドは `content`（食べた内容・料理名、0〜5000文字。空にできるのは、食事で `items` があるときだけ）、`amount`（整数円、0〜100000000）、`recordedOn`（実在する日付、YYYY-MM-DD）です。自炊はさらに `recipe`（1〜20000文字）と `timesEaten`（食べた回数、0〜100000の整数）が必須です。編集は変更するフィールドのみ送れます。

自炊の記録の `costPerMeal` は材料費 `amount / timesEaten` です。0回は `null`、画面では「未計算」と表示します。値は丸めず、画面では小数第2位まで表示します。食事と自炊は独立した記録で、自動転記や費用の合算はしません。

一覧は日付降順、作成時刻降順、ID降順です。`page` の `limit` と `offset` でページを指定します（画面は 50 件ずつ）。不正な入力と見つからない記録は拒否します。

Web の `/meals` はメインナビゲーション「食事・自炊」から開けます。食事／自炊の切替、登録、一覧、編集、再取得、ページ送りに対応します。

記録の形は `apps/web/src/lib/food/food-types.ts` にあります。暗号化より前の D1 の表（`meal_record`・`cooking_record`・`record_photo`）は migration `0050` で削除しました。

## いつもの食べ物・飲み物（2026-12-27）

毎日のように食べるもの・飲むもの（納豆 50g、麦茶 500ml など）を一度登録しておき、食事を記録するときに選べます（新版の `/life/foods`）。

- 1件は `name`（1〜100文字）、`quantity`（いつも食べる量。0 より大きく 100000 以下、小数は2桁まで）、`unit`（g・個・杯など、0〜10文字）、`price`（その量の金額。整数円か `null`）です。
- 飲み物には `ml`（1つの量。0 より大きく 100000 以下、小数は2桁まで）があり、`quantity` はその数、`unit` は空です。`ml` の有無で食べ物と飲み物を見分けます。`price` と `nutrients` は `quantity` の分の合計です。「麦茶 500ml」「麦茶 500ml×2」と表示します。
- `nutrients`（任意）は、`quantity` の分に含まれる栄養素です。`energy`（kcal）、`protein`・`fat`・`carbohydrate`・`salt`（食塩相当量）・`sugar`（糖質）・`fiber`（g）、`potassium`・`calcium`・`iron`・`vitaminC`・`caffeine`（mg）で、値は 0〜100000、小数は3桁までです。分からないものはキーごと省き、0 とは区別します（`apps/web/src/lib/food/nutrients.ts`）。
- 一覧は食べ物、飲み物の順で、それぞれ名前順です。
- 食事と同じ範囲（`food`）に、種類 `foodItem` = 19 として暗号化して置きます（`apps/web/src/lib/food/food-items.ts`、`sealed-food-items.ts`）。`sealed-food.ts` の `items.list`・`add`・`update`・`remove` で読み書きします。更新・削除は、読んだときから変わっていれば断ります。
- 食事の記録は、選んだ食べ物を `items` に写しとして持ちます（`{itemId, name, quantity, unit, price, ml?, nutrients?}` を30件まで）。量を変えると、金額と栄養素も同じ割合で変わります（金額は円未満、栄養素は小数第4位を四捨五入）。いつもの食べ物をあとで変えても消しても、記録した食事はそのままです。
- 食事の金額は、いつもの食べ物の金額の合計を初めの値にします。手で入れたら、その値を使います。
- 一覧などでは、食べ物を「納豆 50g、ご飯 150g」と並べ、そのあとに `content` を出します（`mealText`）。
- 一日の栄養素は、その日の食事の `items` の `nutrients` を足せば出せます（グラフは未実装）。栄養素を登録する前に記録した食事の写しには入っていません。
- 自炊には `items` を持たせません。
- ChatGPT（GPT のアクション）から、書き込み専用の合言葉で1品ずつ足せます（`docs/food-inbox.md`）。

## 写真

食事・自炊の記録には、1件につき6枚まで写真を付けられます。写真はブラウザで暗号化してから、非公開の R2 バケット（`MEDIA`。本番 `shizuku86-home-media`、staging `shizuku86-home-media-staging`）に `PUT /api/v1/blobs/{id}` で置き、`GET` で持ち主にだけ返します。公開 URL はありません。写真の部品は、ひとりごとと共通です（`apps/web/src/lib/photos/`）。

| 操作 | 関数                                                                            |
| ---- | ------------------------------------------------------------------------------- |
| 追加 | `addPhoto`（縮小・暗号化してから `PUT /api/v1/blobs/{id}`）                     |
| 削除 | `removePhoto`（記録から外し、`DELETE /api/v1/blobs/{id}`）                      |
| 取得 | `foodPhotoUrl`（`GET /api/v1/blobs/{id}` を読んで、ブラウザの中で復号して表示） |

- 置けるのは1つ5MB程度までの暗号化したバイト列で、利用者ごとに20000個まで。サーバーは中身を読めません。同じ ID に別のバイト列は置けません（409）。
- 取得は持ち主だけで、`Cache-Control: private, max-age=31536000, immutable` です。
- Web では、写真を最大1600pxの WebP（または JPEG）に縮小してから暗号化して送ります。追加・取り外しはフォームの「保存」で反映します。

置き場所の表は `sealed_blob`、サーバーの処理は `apps/api/src/blobs.ts` です。
