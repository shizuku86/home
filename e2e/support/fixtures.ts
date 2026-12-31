import { test as base } from '@playwright/test'

import { Backend } from './backend'
import { Library } from './library'
import { Owner } from './owner'
import { plainSteps } from './plain-steps'
import { Sleep } from './sleep'

export { expect } from '@playwright/test'

/**
 * The tests run against the real API (apps/api), in the test process: the
 * page's requests to it are answered by `backend`, and `owner` is a user
 * signed up there, signed in on the page. `library` and `sleep` are the
 * owner's records, read and written with their keys.
 *
 * The sleep prompt covers every page until a night is recorded; it is
 * turned off unless a test sets `sleepPrompt`. The evening and the morning
 * cover a phone by the clock: they begin years from now unless a test sets
 * `dayCovers`, so the other tests run at any hour.
 */
export const test = base.extend<{
  sleepPrompt: boolean
  dayCovers: boolean
  backend: Backend
  owner: Owner
  library: Library
  sleep: Sleep
}>({
  sleepPrompt: [false, { option: true }],
  dayCovers: [false, { option: true }],
  backend: async ({ page }, use) => {
    const backend = new Backend()
    await backend.attach(page)
    await use(backend)
  },
  owner: async ({ backend, sleepPrompt, dayCovers }, use) => {
    const owner = await Owner.signUp(backend)
    owner.signInBrowser()
    const sleep = await Sleep.of(owner)
    if (!sleepPrompt) await sleep.set({ prompt: false })
    if (!dayCovers)
      await sleep.routine.savePlan({
        steps: plainSteps,
        coverFrom: '2099-01-01',
      })
    await use(owner)
  },
  library: async ({ owner }, use) => {
    await use(await Library.of(owner))
  },
  sleep: async ({ owner }, use) => {
    await use(await Sleep.of(owner))
  },
})
