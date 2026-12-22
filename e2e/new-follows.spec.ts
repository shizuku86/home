import { expect, test } from './support/fixtures'
import { Owner } from './support/owner'
import type { Backend } from './support/backend'

// フォロワー and フォロー中 of the new profile (試作, docs/new-ui.md), with
// the real API and three other people.

const status = (backend: Backend, follower: Owner, followee: Owner) =>
  backend.sqlite.db
    .prepare(
      `SELECT status FROM follow WHERE follower_id = ? AND followee_id = ?`,
    )
    .get(follower.id, followee.id)?.status

async function people(backend: Backend, owner: Owner) {
  const invite = (name: string) =>
    Owner.invited(backend, owner, {
      email: `${name.toLowerCase()}@example.invalid`,
      name,
    })
  return {
    alice: await invite('Alice'),
    bob: await invite('Bob'),
    carol: await invite('Carol'),
  }
}

const ask = (from: Owner, to: Owner) =>
  from.expect(from.api(`/follows/following/${to.id}`, 'PUT'))
const accept = (by: Owner, from: Owner) =>
  by.expect(by.api(`/follows/followers/${from.id}`, 'PUT'))

test('the counts open the lists, and the tabs switch them', async ({
  page,
  backend,
  owner,
}) => {
  const { alice, bob } = await people(backend, owner)
  await ask(owner, alice)
  await accept(alice, owner)
  await ask(bob, owner)
  await accept(owner, bob)
  owner.signInBrowser()
  await page.goto('/new/profile')
  await page.getByRole('link', { name: '1 フォロー中' }).click()
  await expect(page).toHaveURL(/\/new\/profile\/following$/)
  const rows = page.getByTestId('follow-row')
  // Shown without the password.
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Alice')
  await expect(rows).toContainText(/@[a-z0-9_]{3,20}/)
  await expect(rows.getByRole('link', { name: 'Alice' })).toHaveAttribute(
    'href',
    `/people/${alice.id}`,
  )
  const tabs = page.getByRole('navigation', { name: 'フォローの一覧' })
  await tabs.getByRole('link', { name: 'フォロワー' }).click()
  await expect(page).toHaveURL(/\/new\/profile\/followers$/)
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Bob')
  await expect(rows).toContainText('フォローされています')
  // The tabs do not pile up: ← and the browser's back leave the lists.
  await page.goBack()
  await expect(page).toHaveURL(/\/new\/profile$/)
})

test('requests are answered in place, and a double press answers one', async ({
  page,
  backend,
  owner,
}) => {
  const { alice, bob, carol } = await people(backend, owner)
  for (const person of [alice, bob, carol]) await ask(person, owner)
  owner.signInBrowser()
  await page.goto('/new/profile/followers')
  const rows = page.getByTestId('follow-row')
  await expect(rows).toHaveCount(3)
  // Accepting needs the keys: asked here, then carried on by itself.
  await rows
    .nth(0)
    .getByRole('button', { name: /許可する$/ })
    .click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await owner.unlock(page)
  await expect(rows.nth(0)).toContainText('許可しました')
  await expect(dialog).toHaveCount(0)
  expect(status(backend, alice, owner)).toBe(2)

  await rows.nth(1).getByRole('button', { name: /断る$/ }).dblclick()
  await expect(rows.nth(1)).toContainText('断りました')
  expect(status(backend, bob, owner)).toBeUndefined()
  // Carol, below, is still to be answered.
  await expect(
    rows.nth(2).getByRole('button', { name: /許可する$/ }),
  ).toBeEnabled()
  expect(status(backend, carol, owner)).toBe(1)

  // Opened again, each is where they belong.
  await page.reload()
  await expect(rows).toHaveCount(2)
  await expect(
    page.getByRole('list', { name: 'フォロワー' }).getByTestId('follow-row'),
  ).toContainText('Alice')
})

test('follows back, and ends each from ⋯ only', async ({
  page,
  backend,
  owner,
}) => {
  const { alice } = await people(backend, owner)
  await ask(alice, owner)
  await accept(owner, alice)
  owner.signInBrowser()
  await page.goto('/new/profile/followers')
  const row = page.getByTestId('follow-row')
  await row.getByRole('button', { name: 'Aliceさんをフォローする' }).click()
  await owner.unlock(page)
  await expect(row).toContainText('申請中')
  expect(status(backend, owner, alice)).toBe(1)

  // Pressed twice, ⋯ only opens: what is in it takes no second press.
  const more = row.getByRole('button', { name: 'Aliceさんのフォローの設定' })
  await more.dblclick()
  const dialog = page.getByRole('dialog', { name: 'Aliceさん' })
  await expect(dialog).toBeVisible()
  expect(status(backend, owner, alice)).toBe(1)
  await dialog.getByRole('button', { name: '申請を取り消す' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(
    row.getByRole('button', { name: 'Aliceさんをフォローする' }),
  ).toBeVisible()
  expect(status(backend, owner, alice)).toBeUndefined()

  await more.click()
  await dialog.getByRole('button', { name: 'フォロワーから外す' }).click()
  await expect(row).toContainText('フォロワーから外しました')
  await expect(row).not.toContainText('フォローされています')
  expect(status(backend, alice, owner)).toBeUndefined()
})

test('no one yet, and a list that cannot be read, say so', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.goto('/new/profile/following')
  await expect(page.getByText('まだ誰もフォローしていません')).toBeVisible()
  let down = true
  await page.route(/\/api\/v1\/follows\/people$/, (route) =>
    down
      ? route.fulfill({ status: 500, json: { error: 'down' } })
      : route.fallback(),
  )
  await page.goto('/new/profile/followers')
  await expect(page.getByRole('alert')).toBeVisible()
  down = false
  await page.getByRole('button', { name: 'もう一度読み込む' }).click()
  await expect(page.getByText('フォロワーはまだいません')).toBeVisible()
})
