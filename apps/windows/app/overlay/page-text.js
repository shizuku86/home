// The words of the app's own pages, from text/<language>/windows/<area>.lang
// (docs/text.md), handed over by the app: elements marked `data-text="key"`
// take theirs once read, and `say(key, { name })` gives the rest.

let pageWords = {}

/** Reads the area's words and puts them in the marked elements. */
async function loadPageText(area) {
  try {
    pageWords = await window.__TAURI_INTERNALS__.invoke('page_text', { area })
  } catch {
    // The app is closing the page; it shows no words.
  }
  for (const element of document.querySelectorAll('[data-text]'))
    element.textContent = say(element.dataset.text)
}

/** The key's text, with each `{name}` replaced by `values[name]`. */
function say(key, values = {}) {
  const text = pageWords[key] ?? ''
  return text.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (whole, name) =>
    name in values ? String(values[name]) : whole,
  )
}
