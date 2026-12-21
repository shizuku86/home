import {
  bookGenreLabels,
  readingStatusLabels,
} from '../../shared/book-classification'
import type { PublicAccount, PublicBook } from '../../shared/public-account'
import type { RatingSummary } from '../../shared/ratings'
import { volumeRange } from '../../shared/series-groups'
import type { ListEntry, SeriesGroup } from '../../shared/series-groups'
import { textIn } from '../../shared/text-of'
import { shelfEntries } from './shelf-entries'
import pageText from './text/page.gen'
import type { ShelfEntryBook } from './shelf-entries'

// portfolio.shizuku86.com (docs/accounts-design.md 4, A3): the pages of
// public accounts, rendered here with no script in the browser.

const say = textIn(pageText)

/** Between the facts under a book: ` ・ `. */
const metaJoin = () => ` ${escapeHtml(say('meta.separator'))} `

export function escapeHtml(text: string) {
  return text.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ] ?? c,
  )
}

const label = <T extends string>(labels: Record<T, string>, key: string) =>
  Object.hasOwn(labels, key) ? labels[key as T] : key

/** Only https covers are shown (the API keeps no other). */
function cover(url: string | null) {
  if (!url) return '<div class="cover none" aria-hidden="true"></div>'
  try {
    if (new URL(url).protocol !== 'https:')
      return '<div class="cover none" aria-hidden="true"></div>'
  } catch {
    return '<div class="cover none" aria-hidden="true"></div>'
  }
  return `<img class="cover" src="${escapeHtml(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
}

function book(b: PublicBook) {
  const volume = b.volumeNumber ? ` ${b.volumeNumber}` : ''
  const meta = [
    label(readingStatusLabels, b.readingStatus),
    b.rating !== null ? `★${b.rating.toFixed(1)}` : '',
    ...b.genres.map((g) => label(bookGenreLabels, g)),
  ].filter(Boolean)
  return `<li class="book">
${cover(b.coverImageUrl)}
<div>
<p class="title">${escapeHtml(b.title)}${b.seriesName && !b.title.includes(b.seriesName) ? `<span class="sub">${escapeHtml(say('series.label', { series: b.seriesName, volume }))}</span>` : ''}</p>
${b.authors.length ? `<p class="sub">${escapeHtml(b.authors.join(say('authors.separator')))}</p>` : ''}
<p class="sub">${meta.map(escapeHtml).join(metaJoin())}</p>
</div>
</li>`
}

function layout(title: string, body: string, nonce: string) {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${escapeHtml(title)}</title>
<style nonce="${nonce}">
:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
body { margin: 0 auto; max-width: 56rem; padding: 3rem 1.5rem; line-height: 1.6; }
header { display: flex; gap: 1.25rem; align-items: center; margin-bottom: 2rem; }
.icon { width: 5rem; height: 5rem; border-radius: 50%; object-fit: cover; flex: none; }
h1 { font-size: 1.75rem; margin: 0; }
h2 { font-size: 1.1rem; margin-top: 2rem; }
.bio { white-space: pre-wrap; margin: 0.5rem 0 0; }
.sub { color: GrayText; font-size: 0.85rem; margin: 0; }
.books { list-style: none; padding: 0; display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); }
.book { display: flex; gap: 0.75rem; }
.cover { width: 4rem; height: 5.75rem; object-fit: cover; border-radius: 0.25rem; flex: none; }
.cover.none { background: color-mix(in srgb, GrayText 20%, transparent); }
.title { font-weight: 600; margin: 0; }
</style>
</head>
<body>
${body}
</body>
</html>`
}

/** The score of a series: one value, or the spread of several. */
function seriesRating(rating: RatingSummary | null) {
  if (!rating) return ''
  return rating.kind === 'same'
    ? `★${rating.value.toFixed(1)}`
    : `★${rating.min.toFixed(1)}〜${rating.max.toFixed(1)}`
}

/** A series shown once: its first book's cover, the count and range. */
function series(group: SeriesGroup<ShelfEntryBook>) {
  const first = group.books[0]
  const range = volumeRange(group.books)
  const meta = [
    range
      ? say('series.count-range', { count: group.books.length, range })
      : say('series.count', { count: group.books.length }),
    seriesRating(group.rating),
  ].filter(Boolean)
  return `<li class="book">
${cover(first.coverImageUrl)}
<div>
<p class="title">${escapeHtml(group.seriesName)}</p>
${first.authors.length ? `<p class="sub">${escapeHtml(first.authors.join(say('authors.separator')))}</p>` : ''}
<p class="sub">${meta.map(escapeHtml).join(metaJoin())}</p>
</div>
</li>`
}

function entries(list: ListEntry<ShelfEntryBook>[]) {
  return list
    .map((entry) => (entry.kind === 'book' ? book(entry.book) : series(entry)))
    .join('')
}

export function accountPage(account: PublicAccount, nonce: string) {
  const handle = escapeHtml(account.handle)
  // Books and magazines apart, as in the owner's library, each in the
  // order the owner chose for others (older answers carry no view).
  const view = account.view ?? {}
  const books = account.books.filter((b) => !b.magazine)
  const magazines = account.books.filter((b) => b.magazine)
  const icon =
    account.iconVersion !== null
      ? `<img class="icon" src="/@${handle}/icon?v=${account.iconVersion}" alt="">`
      : ''
  return layout(
    `${account.name} (@${account.handle})`,
    `<header>
${icon}
<div>
<h1>${escapeHtml(account.name)}</h1>
<p class="sub">@${handle}</p>
${account.bio ? `<p class="bio">${escapeHtml(account.bio)}</p>` : ''}
</div>
</header>
<h2>${escapeHtml(say('books.heading', { count: books.length }))}</h2>
${
  books.length
    ? `<ul class="books">${entries(shelfEntries(books, view.books))}</ul>`
    : `<p class="sub">${escapeHtml(say('books.none'))}</p>`
}${
      magazines.length
        ? `
<h2>${escapeHtml(say('magazines.heading', { count: magazines.length }))}</h2>
<ul class="books">${entries(shelfEntries(magazines, view.magazines))}</ul>`
        : ''
    }`,
    nonce,
  )
}

export function messagePage(title: string, text: string, nonce: string) {
  return layout(
    title,
    `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(text)}</p>`,
    nonce,
  )
}
