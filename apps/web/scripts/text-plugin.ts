import { join } from 'node:path'
import type { Plugin } from 'vite'

import { generateTexts } from '../../../scripts/text-files.ts'

/**
 * Writes the text modules from the repository's `text/` before a build,
 * and again when a `.lang` file changes while the dev server runs
 * (docs/text.md).
 */
export function textFiles(): Plugin {
  const rootDir = join(import.meta.dirname, '..', '..', '..')
  return {
    name: 'shizuku86-text-files',
    buildStart() {
      generateTexts(rootDir)
    },
    configureServer(server) {
      const textDir = join(rootDir, 'text')
      server.watcher.add(textDir)
      const again = (file: string) => {
        if (!file.endsWith('.lang')) return
        try {
          generateTexts(rootDir)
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
