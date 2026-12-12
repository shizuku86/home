import { FakeApp } from './support/fake-app'
import { expect, test } from './support/fixtures'

// In the Windows app's window, the page writes the night's events the app
// keeps (an emergency unlock, the app stopped, the clock set) to the
// sleep records, a record each with the event's id, and tells the app
// which of the ids it handed over the records have (docs/windows-app-design.md 7). The
// app is played in the page; what it keeps is tested in Rust.

test('in the Windows app, the page writes the night’s events and says which the records have', async ({
  page,
  owner,
}) => {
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
          from: '2026-12-13T01:00:00',
          to: '2026-12-12T20:00:00',
        },
      },
    ],
    checked: [id, other],
  })
  await owner.enter(page, '/sleep')
  await expect.poll(seen).toEqual([id])

  // A new page, with nothing to write, reads it back from the server.
  await app.keepPending({ events: [], checked: [id, other] })
  await page.reload()
  await expect.poll(seen).toEqual([id])
})
