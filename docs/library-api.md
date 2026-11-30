# Library API

The first library domain separates bibliographic records from owned copies:

- `book`: ISBN, title, publication metadata, series/volume, language,
  edition, cover URL, metadata provenance, an Amazon ISBN search URL, and an
  optional Amazon product-page URL;
- `book_series`: reusable, account-owned series names;
- `book_tag` and `book_tag_assignment`: reusable tags and their many-to-many book
  assignments;
- `book_author`: ordered contributor names and roles;
- `book_copy`: format, quantity, status, acquisition date, notes, and location;
- `library_location`: user-owned shelves or storage locations.

All records belong to the authenticated account. A valid ISBN-13 is required when
registering a book. It is normalized by removing spaces and hyphens and is accepted
only when its check digit is valid. The same account cannot register the same ISBN-13
twice.

The web registration flow accepts keyboard-wedge barcode scanners (including their
Enter suffix) and provides camera scanning for EAN-13 ISBN barcodes beginning with
`978` or `979`. For Japanese books it then accepts the second `192` price
barcode and derives the four-digit C-code and the list price before tax. The price
barcode is optional because it is not present on every book. Manual input remains
available as a fallback.

The scan field is a buffer separate from the form's ISBN. It is cleared as soon as
Enter arrives, so a reader that sends the ISBN and the price code back to back
never joins them into one string. The codes may come in either order: a `192`
price code is applied to the form whenever it arrives, including while the
lookup is still running, and the lookup result keeps it. Another ISBN scanned
during a lookup is ignored with a notice. Focus stays in the scan field.

Each book also records a reading status (`unread` 積読, `reading` 読書中,
`finished` 読了; new books start as `unread`), an optional genre, and where it is
kept. The genre is one of `manga`, `novel`, `light_novel`, `nonfiction`,
`technical`, `business`, `practical`, `study`, `picture_book`, and `other`. The
lookup suggests it with `inferGenre` (`apps/shared/book-classification.ts`) from
the C-code (target, form, and content digits), NDL's NDC, and the series label,
and returns those clues as `classification` so the form can refine the genre when
a price code arrives after the lookup, unless the user already picked one. The
storage location is a free-form name (`locationName`) such as `リビングの本棚`;
it is created on first use in `library_location`, applied to every copy of the
book, and offered again as a suggestion. Client-supplied location ids are ignored
so a copy can only point at the user's own locations. The form keeps the last
location for the next registration because books are usually shelved together.

Publication pricing is kept separate from acquisition data. Each owned copy records
whether it was acquired new, used, or with an unknown condition, plus an optional
actual purchase price. This allows the same title's list price and the amount actually
paid for a used copy to coexist without ambiguity. New registrations default to
`new`. When a price barcode is present, its pre-tax list price initializes the
purchase-price field and can be replaced with the amount actually paid.

## Endpoints

All endpoints require the Better Auth session cookie.

| Method   | Path                            | Purpose                               |
| -------- | ------------------------------- | ------------------------------------- |
| `GET`    | `/api/v1/books`                 | List or search by title, ISBN, author |
| `GET`    | `/api/v1/books/lookup?isbn=...` | Look up metadata for an ISBN-13       |
| `GET`    | `/api/v1/books/series`          | List previously used series           |
| `GET`    | `/api/v1/books/tags`            | List previously used tags             |
| `GET`    | `/api/v1/books/locations`       | List previously used locations        |
| `POST`   | `/api/v1/books`                 | Register a book and owned copies      |
| `GET`    | `/api/v1/books/{id}`            | Read one book                         |
| `PATCH`  | `/api/v1/books/{id}`            | Update metadata and contributors      |
| `DELETE` | `/api/v1/books/{id}`            | Delete the book and its owned copies  |

Metadata lookup queries openBD and the NDL Search OpenSearch API in parallel, plus
Google Books when the Worker secret `GOOGLE_BOOKS_API_KEY` is configured. Each field
is taken from the first provider that has it, in the order openBD, NDL, Google
Books; the title and subtitle always come from the same provider. A failing provider
does not block the others. When no provider has a title, the lookup returns `404` so
the client can switch to manual entry. In practice openBD rarely has covers, so a
cover is usually only found when Google Books is configured.

Provider data uses library-catalog formats, which `apps/shared/book-metadata.ts`
converts before it reaches the form:

- contributor names such as `夏目, 漱石, 1867-1916` become `夏目漱石`, and
  `Smith, John` becomes `John Smith`; a role after a slash or space
  (`山田太郎／訳`) is split into the role; catalog entries without a role code
  default to `著者`, while unknown ONIX role codes stay empty;
- compact dates such as `200306` become `2003-06`;
- `Title : Subtitle` titles are split into title and subtitle.
- parallel titles after `=` (`ルリドラゴン = RURIDRAGON 1`) are dropped, and a
  volume number found only there moves to the main title (`ルリドラゴン 1`); this
  applies only when the main title is Japanese and the parallel title is not.

POST and PATCH apply the same normalization to data entered by hand. Titles and
subtitles only have their whitespace tidied, because symbols at either end can be
part of a real title (`;SELECT入門`). Publishers, series names, volumes, and tags
also lose stray leading or trailing commas and semicolons. Contributors are
deduplicated and lose stray separators (`,` `/` `・` `:`) around the name.
Publication dates are normalized as above. A title that is empty after
whitespace is removed is rejected with `400`. Contributors are edited one row per person with a separate role, so
the web forms no longer split comma-separated names.

Series and volume are optional. A series name may be selected from previously used
names or entered to create a new series. Volume accepts values such as `1`, `上`, or
`下`. Language defaults to Japanese and also supports Korean, English, and other.
Each book can have multiple reusable free-form tags such as `技術書`, `新書`, or
`小説`. Edition is still accepted by the API and shown when stored, but the web
forms no longer ask for it.

The registration form shows only the title, contributors, price code, acquisition
condition, purchase price, and tags. The remaining fields are folded under
「詳細」, which opens automatically when the lookup fails or misses anything other
than the cover. The notice lists the fields the lookup could not fill.

### Series and volume suggestions

The lookup first fills the series and volume from the catalog data by rule, at
no cost (`apps/api/src/book-series-rules.ts`):

- comics (C-code form `9`, NDC 726.1, or a label containing コミック/マンガ) use
  the work title (NDL title, or the openBD title without its `=` parallel title
  and trailing volume) and the volume as an Arabic numeral, or no volume when
  the data has none;
- other books with a label (shinsho, bunko, light novels, …) use the label name,
  such as `岩波新書 新赤版 ; 1984`, and its serial number (a numeric NDL volume
  counts as the serial); author marks such as `な-1-1` are not serials;
- `上`/`中`/`下`/`前`/`後` parts, and numbered works without a label, use the
  work title and the NDL volume.

The response then sets `seriesSuggestedBy: "catalog"`. Only when these rules
cannot name a series (a book with no series data; a comic always gets its work
title, with an empty volume when the data has none) and the Worker secret `ANTHROPIC_API_KEY` is configured,
the lookup asks Claude Haiku (`claude-haiku-5-5`) for the series name and volume. The client may pass the
scanned `priceCode` so the C-code is available. Claude receives the title,
publisher, authors, the catalog clues (openBD series/label and volume, NDL series
title, volume, and NDC classification), and the user's existing series names, and
follows these rules:

- comics (C-code form `9`, NDC 726.1, or a comics label) use the work title as
  the series and an Arabic numeral as the volume;
- other books in shinsho, bunko, and similar labels use the label name as the series and
  the label's serial number as the volume when the data has one;
- two-part books use `上`/`中`/`下`/`前`/`後`.

Answers are only kept when grounded in the catalog data: the series name must
appear in the title or catalog clues (the user's existing spelling is then
reused), and a volume number must appear in the title, an explicit volume field,
or a label serial number. Classification codes and bunko author marks such as
`な-1-1` never count as evidence. Without a key, or when the call fails or is
refused, the fields stay empty and registration continues normally. The response
sets `seriesSuggestedBy: "ai"` and the form marks the fields as AI suggestions.

### Covers

Google Books search results usually carry only a small thumbnail, so after an
exact ISBN-13 match the lookup reads the volume detail endpoint and uses the
largest image available, without the `edge=curl` page effect. Covers on the
registration form and the detail page open full size when tapped.

For ISBNs beginning with `978`, the ISBN-10 equals the Amazon ASIN of the printed
book, so the lookup also returns `amazonProductUrl`
(`https://www.amazon.co.jp/dp/{ISBN-10}/`) and the form fills it in. Editing an
older record without a product URL proposes the same URL. `979` ISBNs have no
ISBN-10, so only the ISBN search link is generated. Amazon pages are not scraped,
and Amazon-hosted product images are not embedded or stored.

In registration and editing, recognized Amazon Japan product URLs (`/dp/{ASIN}`,
`/gp/product/{ASIN}`, `/gp/aw/d/{ASIN}`, and `/exec/obidos/ASIN/{ASIN}`) are
normalized to `https://www.amazon.co.jp/dp/{ASIN}/` when the field loses focus
and when saving. Extra paths, query parameters (including `ref` and affiliate tags),
and fragments are removed. The API applies the same normalization after URL
validation for both POST and PATCH. Unrecognized URLs retain their existing behavior;
the separate Amazon search URL is unchanged. PATCH omission leaves the stored value
unchanged, and `null` clears it. Existing records are normalized when their product
URL is submitted again, without a bulk data migration.

The generated OpenAPI document is available at `/api/v1/openapi.json`. Location and
copy-specific editing endpoints will be added in a later library iteration.

### 蔵書詳細の短縮URL

Web の一覧からのリンクは `/library/<22文字のBase64url>` を使用する。
`apps/shared/book-url-id.ts` で UUID v4 の16バイト全体を可逆変換し、
36文字のID部分を22文字に短縮する。切り詰めやハッシュではなく、
`crypto.randomUUID()` の122ビットのランダム性と一意性を維持する。

詳細画面では元のUUIDに復元して GET・PATCH・DELETE のすべてに使用する。
既存の `/library/<UUID>` も引き続き直接表示でき、一覧のキャッシュがなくても動作する。
既存データにも同じ変換を適用するため、DBの主キー・外部キー・APIレスポンスの変更、
追加の対応表、データ移行は不要。UUID v4 以外のIDはそのまま扱う。
APIは従来どおりUUIDを受け取り、短縮IDを直接APIに送る仕様には変更しない。
URLはアクセス権の代わりにはならず、既存のセッション認証とユーザー単位の照合を維持する。
