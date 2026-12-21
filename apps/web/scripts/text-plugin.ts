import { join } from 'node:path'
import type { Plugin } from 'vite'

import { generateTexts } from './text-files'

/**
 * Writes `src/text/*.gen.ts` from `text/` before a build, and again when a
 * `.lang` file changes while the dev server runs (docs/text.md).
 */
export function textFiles(): Plugin {
  const webDir = join(import.meta.dirname, '..')
  return {
    name: 'shizuku86-text-files',
    buildStart() {
      generateTexts(webDir)
    },
    configureServer(server) {
      const textDir = join(webDir, 'text')
      server.watcher.add(textDir)
      const again = (file: string) => {
        if (!file.endsWith('.lang')) return
        try {
          generateTexts(webDir)
        } catch (cause) {
          server.config.logger.error(String(cause))
        }
      }
      server.watcher.on('add', again)
      server.watcher.on('change', again)
      server.watcher.on('unlink', again)
    },
  }
}
