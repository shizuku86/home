import { join } from 'node:path'

import { generateTexts } from './text-files'

/** Writes the text modules before the tests, which import them (docs/text.md). */
export default function setup() {
  generateTexts(join(import.meta.dirname, '..'))
}
