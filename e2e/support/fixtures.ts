import { test as base } from '@playwright/test'

import { Backend } from './backend'
import { Library } from './library'
import { Owner } from './owner'
import { Sleep } from './sleep'

export { expect } from '@playwright/test'

/**
 * The tests run against the real API (apps/api), in the test process: the
 * page's requests to it are answered by `backend`, and `owner` is a user
 * signed up there, signed in on the page. `library` and `sleep` are the
 * owner's records, read and written with their keys.
 *
 * The sleep prompt covers every page until a night is recorded; it is
 * turned off unless a test sets `sleepPrompt`.
 */
export const test = base.extend<{
  sleepPrompt: boolean
  backend: Backend
  owner: Owner
  library: Library
  sleep: Sleep
}>({
  sleepPrompt: [false, { option: true }],
  backend: async ({ page }, use) => {
    const backend = new Backend()
    await backend.attach(page)
    await use(backend)
  },
  owner: async ({ backend, sleepPrompt }, use) => {
    const owner = await Owner.signUp(backend)
    owner.signInBrowser()
    if (!sleepPrompt) await (await Sleep.of(owner)).set({ prompt: false })
    await use(owner)
  },
  library: async ({ owner }, use) => {
    await use(await Library.of(owner))
  },
  sleep: async ({ owner }, use) => {
    await use(await Sleep.of(owner))
  },
})
