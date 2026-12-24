import { execFileSync } from 'node:child_process'

import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'

import { textFiles } from './scripts/text-plugin.ts'

// The commit this build is made from, shown in the site footer. A build
// outside a Git checkout, or from a tree with uncommitted or untracked
// changes, is not that commit and has none.
function commitSha() {
  try {
    const changes = execFileSync('git', ['status', '--porcelain'], {
      encoding: 'utf8',
    })
    if (changes.trim()) return ''
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim()
  } catch {
    return ''
  }
}

const config = defineConfig({
  define: {
    'import.meta.env.VITE_COMMIT_SHA': JSON.stringify(commitSha()),
  },
  resolve: { tsconfigPaths: true },
  plugins: [
    textFiles(),
    devtools(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
