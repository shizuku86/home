import { FakeApp } from './support/fake-app'
import { expect, test } from './support/fixtures'

// In the Windows app's window, the page hands the app the newest sleep
// record it decrypted, so おやすみ pressed on another device restricts the
// PC and おはよう opens it (docs/windows-app-design.md 4). The app is
// played in the page; its rules are tested in Rust.

interface HandedSleep {
  user: string
  record: { id: string; sleptAt: number | null; wokeAt: number | null } | null
}

test('in the Windows app, the page hands the app the newest sleep record', async ({
  page,
  owner,
  sleep,
}) => {
  const app = await FakeApp.install(page)
  const handed = async () =>
    (await app.last('sleep_changed'))?.state as HandedSleep | null | undefined

  // おやすみ pressed on another device, an hour ago.
  const sleptAt = new Date(Date.now() - 60 * 60_000)
  sleptAt.setSeconds(0, 0)
  const { id } = await sleep.add({ sleptAt: sleptAt.toISOString() })
  await owner.enter(page, '/old/health/sleep')
  await expect
    .poll(async () => (await handed())?.record)
    .toEqual({ id, sleptAt: sleptAt.getTime(), wokeAt: null })

  // おはよう pressed here completes the night, and the app is told.
  await page.getByRole('button', { name: 'おはよう' }).click()
  await expect
    .poll(async () => (await handed())?.record?.wokeAt ?? null)
    .not.toBeNull()
  expect((await handed())?.record?.id).toBe(id)
})
