# New releases

The library page links to `/library/releases`, which lists new and upcoming books
for the series, authors, and keywords the user follows. Notifications are shown
in the web app only (no e-mail or push).

## Watches (`release_watch`)

A watch is a series, an author, or a keyword. Watches are created from the
library automatically when the releases page or a check runs:

| Genre                                | Watched                        |
| ------------------------------------ | ------------------------------ |
| 漫画                                 | the series (work title)        |
| 小説・ライトノベル・ノンフィクション | authors with role 著者 or none |

Light-novel series are stored as label names (`電撃文庫`), which would match a
whole imprint, so light novels follow their authors instead. Technical and
business books have no automatic watch; add keywords for them by hand.

Turning an automatic watch off keeps the row (`enabled = 0`), so it is not
recreated. Manual watches can be deleted. `origin` tells the two apart.

## Checking (`release_item`)

A daily Cron Trigger (`0 21 * * *`, 06:00 JST, production Worker only) and the
「今すぐ確認」 button run `checkReleases` for each user:

1. add automatic watches for new series and authors;
2. take the 40 least recently checked enabled watches (to stay inside the
   Google Books quota);
3. search Google Books newest first (`intitle:` for series, `inauthor:` for
   authors, plain text for keywords);
4. keep results whose title contains the series name, whose author matches
   exactly (ignoring spaces and width), or whose title contains the keyword,
   published in the last 90 days or later (upcoming);
5. skip ISBNs the user already owns and store the rest once per user and ISBN.

The Google Books key's daily quota is shared with book lookups, so checks are
budgeted in `release_check`:

- each user may spend 200 searches per UTC day on release checks (cron and
  manual together); a check reserves its searches first, with a
  compare-and-set UPDATE so two checks running at once cannot both spend the
  same budget (the loser gets `busy`);
- 「今すぐ確認」 is limited to once every 10 minutes;
- one cron run spends at most 400 searches across all users;
- a throttled manual check answers `429` with `cooldown`, `exhausted`, or `busy`
  and `Retry-After`, and the page explains it.

The check needs the Worker secret `GOOGLE_BOOKS_API_KEY`; without it nothing is
fetched and the API reports `enabled: false`. A failing search for one watch is
retried on the next run. Releases the user registers later disappear from the
list.

## API

All endpoints require the session cookie and only touch the user's own rows.

| Method   | Path                               | Purpose                                  |
| -------- | ---------------------------------- | ---------------------------------------- |
| `GET`    | `/api/v1/releases?status=new\|all` | Releases and the unread count            |
| `PATCH`  | `/api/v1/releases/items/{id}`      | Mark one release `seen` or `dismissed`   |
| `POST`   | `/api/v1/releases/seen`            | Mark every new release as seen           |
| `POST`   | `/api/v1/releases/check`           | Check now                                |
| `GET`    | `/api/v1/releases/watches`         | List watches (adds automatic ones first) |
| `POST`   | `/api/v1/releases/watches`         | Add or re-enable a manual watch          |
| `PATCH`  | `/api/v1/releases/watches/{id}`    | Turn a watch on or off                   |
| `DELETE` | `/api/v1/releases/watches/{id}`    | Delete a manual watch                    |

## Not yet

- Trending books per genre (for technical books) need sales data, such as the
  Rakuten Books API, which is not connected yet.
- NDL Search and Rakuten Books are not used as release sources yet.
