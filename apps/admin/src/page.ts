// home.shizuku86.com/admin, handed here by the web app (docs/accounts-design.md 3.4): pages rendered here,
// with no script in the browser. The API decides who may see them.

export interface UsageMetric {
  id: string
  label: string
  limit: number
  remaining: number
  used: number
}

export interface Usage {
  generatedAt: string
  resetAt: string
  metrics: UsageMetric[]
}

export type Outcome =
  | { kind: 'usage'; usage: Usage }
  | { kind: 'signed-out' }
  | { kind: 'forbidden' }
  | { kind: 'failed'; notConfigured: boolean }

export function escapeHtml(text: string) {
  return text.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ] ?? c,
  )
}

const number = new Intl.NumberFormat('ja-JP')
const time = new Intl.DateTimeFormat('ja-JP', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Tokyo',
})

function metric(m: UsageMetric) {
  const ratio = m.limit > 0 ? Math.min(1, m.used / m.limit) : 0
  const percent = Math.round(ratio * 100)
  return `<li>
  <div class="row"><span>${escapeHtml(m.label)}</span><span>${percent}%</span></div>
  <meter min="0" max="${m.limit}" value="${Math.min(m.used, m.limit)}" low="${m.limit * 0.7}" high="${m.limit * 0.9}" optimum="0">${percent}%</meter>
  <p class="sub">${number.format(m.used)} / ${number.format(m.limit)}（残り ${number.format(m.remaining)}）</p>
</li>`
}

function body(outcome: Outcome, homeOrigin: string) {
  switch (outcome.kind) {
    case 'usage':
      return `<h2>Cloudflare 利用状況（無料枠・1日）</h2>
<ul class="metrics">${outcome.usage.metrics.map(metric).join('')}</ul>
<p class="sub">取得: ${escapeHtml(time.format(new Date(outcome.usage.generatedAt)))}
・リセット: ${escapeHtml(time.format(new Date(outcome.usage.resetAt)))}</p>`
    case 'signed-out':
      return `<p>ログインが必要です。</p>
<p><a href="${escapeHtml(homeOrigin)}/login">home でログインする</a></p>`
    case 'forbidden':
      return `<p>このページは管理者だけが見られます。</p>`
    case 'failed':
      return outcome.notConfigured
        ? `<p role="alert">Cloudflare の API トークンが設定されていません。</p>`
        : `<p role="alert">利用状況を読み込めませんでした。少しあとで開き直してください。</p>`
  }
}

export function renderPage(
  outcome: Outcome,
  homeOrigin: string,
  nonce: string,
) {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>管理 - shizuku86</title>
<style nonce="${nonce}">
:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
body { margin: 0 auto; max-width: 40rem; padding: 3rem 1.5rem; line-height: 1.6; }
h1 { font-size: 1.75rem; margin: 0 0 1.5rem; }
h2 { font-size: 1.1rem; }
.metrics { list-style: none; padding: 0; display: grid; gap: 1rem; }
.row { display: flex; justify-content: space-between; font-weight: 600; }
meter { width: 100%; height: 0.75rem; }
.sub { color: GrayText; font-size: 0.85rem; margin: 0.25rem 0; }
</style>
</head>
<body>
<h1>管理</h1>
${body(outcome, homeOrigin)}
</body>
</html>`
}
