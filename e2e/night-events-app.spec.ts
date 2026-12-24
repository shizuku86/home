import { FakeApp } from './support/fake-app'
import { expect, test } from './support/fixtures'

// In the Windows app's window, the page writes the night's events the app
// keeps (an emergency unlock, the app stopped, the clock set) to the
// sleep records, a record each with the event's id, and tells the app
// which of the ids it handed over the records have, and the sleep analysis
// marks the day (docs/windows-app-design.md 7). The
// app is played in the page; what it keeps is tested in Rust.

test('in the Windows app, the page writes the night’s events and says which the records have', async ({
  page,
  owner,
}) => {
  // Two hours ago, in the PC's (here the browser's) local time.
  const local = (at: Date) =>
    new Date(at.getTime() - at.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 19)
  const from = local(new Date(Date.now() - 2 * 3_600_000))
  const to = local(new Date(Date.now() - 7 * 3_600_000))
  const id = crypto.randomUUID()
  const other = crypto.randomUUID()
  const app = await FakeApp.install(page)
  const seen = async () =>
    ((await app.last('events_seen'))?.held as string[] | undefined) ?? null
  await app.keepPending({
    events: [
      {
        id,
        event: {
          kind: 'clockChanged',
          from,
          to,
        },
      },
    ],
    checked: [id, other],
  })
  await owner.enter(page, '/old/health/sleep')
  await expect.poll(seen).toEqual([id])

  // A new page, with nothing to write, reads it back from the server.
  await app.keepPending({ events: [], checked: [id, other] })
  await page.reload()
  await expect.poll(seen).toEqual([id])
  // The sleep analysis marks it, without the times set.
  await expect(page.getByTestId('sleep-marks')).toHaveText(
    'この期間の夜の制限: 時計の変更あり',
  )
})
