import { join } from 'node:path'

import { generateTexts } from './text-files'

/** Writes the page text before the tests, which import it (docs/text.md). */
export default function setup() {
  generateTexts(join(import.meta.dirname, '..'))
}
