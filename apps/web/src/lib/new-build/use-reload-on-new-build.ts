import { useEffect } from 'react'
import { reloadForNewBuild } from './reload-for-new-build'

/** Whether the user is typing: a reload now could lose what they typed. */
function typing() {
  const active = document.activeElement
  return (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    (active instanceof HTMLElement && active.isContentEditable)
  )
}

/**
 * After a deploy, a tab opened before it cannot load the old version's
 * split files. Instead of an error, the page reloads once into the new
 * version. Not while typing (a link's preload on hover fails too): the
 * error then goes on, and `AppError` offers the reload if a page needs it.
 */
export function useReloadOnNewBuild() {
  useEffect(() => {
    const onPreloadError = (event: Event) => {
      if (!typing() && reloadForNewBuild()) event.preventDefault()
    }
    window.addEventListener('vite:preloadError', onPreloadError)
    return () => window.removeEventListener('vite:preloadError', onPreloadError)
  }, [])
}
