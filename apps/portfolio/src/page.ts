import {
  bookGenreLabels,
  readingStatusLabels,
} from '../../shared/book-classification'

// portfolio.shizuku86.com (docs/accounts-design.md 4, A3): the pages of
// public accounts, rendered here with no script in the browser.

export interface PublicBook {
  title: string
  subtitle: string | null
  authors: string[]
  seriesName: string | null
  volumeNumber: string | null
  publisher: string | null
  coverImageUrl: string | null
  tags: string[]
  readingStatus: string
  rating: number | null
  genres: string[]
  /** A magazine issue (雑誌); books have none. */
  magazine?: { year: number; issue: number; week: number | null } | null
}

export interface PublicAccount {
  handle: string
  name: string
  bio: string
  iconVersion: number | null
  books: PublicBook[]
}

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
<p class="title">${escapeHtml(b.title)}${b.seriesName && !b.title.includes(b.seriesName) ? `<span class="sub">（${escapeHtml(b.seriesName)}${escapeHtml(volume)}）</span>` : ''}</p>
${b.authors.length ? `<p class="sub">${escapeHtml(b.authors.join('、'))}</p>` : ''}
<p class="sub">${meta.map(escapeHtml).join(' ・ ')}</p>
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

/** Magazine issues by magazine, then by year, month and week. */
function byIssue(a: PublicBook, b: PublicBook) {
  const order = (m: NonNullable<PublicBook['magazine']>) =>
    m.year * 1000 + m.issue * 10 + (m.week ?? 0)
  return (
    (a.seriesName ?? a.title).localeCompare(b.seriesName ?? b.title, 'ja') ||
    order(a.magazine!) - order(b.magazine!)
  )
}

export function accountPage(account: PublicAccount, nonce: string) {
  const handle = escapeHtml(account.handle)
  // Books and magazines apart, as in the owner's library.
  const books = account.books.filter((b) => !b.magazine)
  const magazines = account.books.filter((b) => b.magazine).sort(byIssue)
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
<h2>本棚（${books.length}冊）</h2>
${
  books.length
    ? `<ul class="books">${books.map(book).join('')}</ul>`
    : '<p class="sub">まだ本はありません。</p>'
}${
      magazines.length
        ? `
<h2>雑誌（${magazines.length}冊）</h2>
<ul class="books">${magazines.map(book).join('')}</ul>`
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
