// The words of the app's own pages, from text/<language>/windows/<area>.lang
// (docs/text.md), handed over by the app: elements marked `data-text="key"`
// take theirs once read, and `say(key, { name })` gives the rest. The page
// stays hidden (`<body hidden>`) until then, so no button shows without
// its name; asking again until the app answers.

let pageWords = {}

/** Reads the area's words, puts them in the marked elements, shows the page. */
async function loadPageText(area) {
  for (;;) {
    try {
      pageWords = await window.__TAURI_INTERNALS__.invoke('page_text', {
        area,
      })
      break
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
  for (const element of document.querySelectorAll('[data-text]'))
    element.textContent = say(element.dataset.text)
  document.body.hidden = false
}

/** The key's text, with each `{name}` replaced by `values[name]`. */
function say(key, values = {}) {
  const text = pageWords[key] ?? ''
  return text.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (whole, name) =>
    name in values ? String(values[name]) : whole,
  )
}
