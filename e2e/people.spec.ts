import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  createAccount,
  deriveLoginSecrets,
  loadSodium,
} from '../packages/e2ee/src/index'

// The people page (docs/e2ee-design.md 4.9): following asks, keeping the
// other person's keys as first seen; accepting lets them in. Real
// libsodium in the browser and here, against a mocked API.

const email = 'me@example.invalid'
const password = 'correct horse battery staple'
const me = 'me'

type Person = {
  id: string
  name: string
  following: string
  follower: string
  bio?: string
}

async function account(id: string, unlock: string) {
  const sodium = await loadSodium()
  const created = createAccount(sodium, id, unlock, new Date())
  return {
    ...created.wire,
    bundles: created.wire.bundles.map((b) => ({ ...b, revision: '1' })),
  }
}

async function mockServer(page: Page, people: Person[]) {
  const sodium = await loadSodium()
  const secrets = deriveLoginSecrets(sodium, email, password)
  const mine = await account(me, secrets.unlock)
  const keys = new Map<string, Awaited<ReturnType<typeof account>>>()
  for (const p of people) keys.set(p.id, await account(p.id, 'whatever'))
  const server = { account: mine, people, calls: [] as string[], keys }

  await page.addInitScript(() =>
    localStorage.setItem('shizuku86-e2ee-nohold:me', '1'),
  )
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: me, name: 'Me', email },
        session: { id: 's', userId: me, expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/keys/me', (route) =>
    route.fulfill({ json: { account: server.account } }),
  )
  await page.route('**/api/v1/keys/me/vault', (route) => {
    const body = route.request().postDataJSON() as {
      expectedVersion: string
      vault: typeof mine.vault
    }
    if (server.account.vault.version !== body.expectedVersion)
      return route.fulfill({ status: 409, json: { error: 'changed' } })
    server.account = { ...server.account, vault: body.vault }
    server.calls.push('vault')
    return route.fulfill({ json: { ok: true } })
  })
  await page.route(/\/api\/v1\/follows\/.*/, (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1/follows', '')
    if (path === '/people')
      return route.fulfill({ json: { people: server.people } })
    const key = /^\/people\/([^/]+)\/key$/.exec(path)
    if (key) {
      const wire = server.keys.get(key[1])!
      return route.fulfill({
        json: {
          keyVersion: wire.keyVersion,
          signingPublicKey: wire.signingPublicKey,
          receivingPublicKey: wire.receivingPublicKey,
          createdAt: wire.createdAt,
          signature: wire.signature,
        },
      })
    }
    if (request.headers()['x-expected-user'] !== me)
      return route.fulfill({ status: 400, json: { error: 'no' } })
    server.calls.push(`${request.method()} ${path}`)
    const [, side, id] = path.split('/')
    const person = server.people.find((p) => p.id === id)!
    if (side === 'following')
      person.following = request.method() === 'PUT' ? 'asked' : 'none'
    else person.follower = request.method() === 'PUT' ? 'accepted' : 'none'
    return route.fulfill({ json: { ok: true } })
  })
  return server
}

async function open(page: Page) {
  await page.goto('/people')
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'みんな' })).toBeVisible()
}

test('follows someone, keeping their keys as first seen', async ({ page }) => {
  const server = await mockServer(page, [
    {
      id: 'friend',
      name: 'Friend',
      following: 'none',
      follower: 'none',
      bio: 'ミステリーをよく読みます',
    },
  ])
  await open(page)
  await expect(page.getByTestId('person-bio')).toHaveText(
    'ミステリーをよく読みます',
  )
  const row = page.getByTestId('person').filter({ hasText: 'Friend' })
  await row.getByRole('button', { name: 'フォローする' }).click()
  await expect(
    row.getByRole('button', { name: '申請中（取り消す）' }),
  ).toBeVisible()
  // The keys were kept (in the vault) before asking.
  expect(server.calls).toEqual(['vault', 'PUT /following/friend'])

  await row.getByRole('button', { name: '申請中（取り消す）' }).click()
  await expect(row.getByRole('button', { name: 'フォローする' })).toBeVisible()
  expect(server.calls.at(-1)).toBe('DELETE /following/friend')
})

test('accepts or refuses someone who asks', async ({ page }) => {
  const server = await mockServer(page, [
    { id: 'a', name: 'Asker', following: 'none', follower: 'asked' },
    { id: 'b', name: 'Other', following: 'none', follower: 'asked' },
  ])
  await open(page)
  const asking = page.getByRole('heading', { name: 'フォローのお願い' })
  await expect(asking).toBeVisible()
  const list = page.locator('section').filter({ has: asking })
  await list
    .getByRole('listitem')
    .filter({ hasText: 'Asker' })
    .getByRole('button', { name: '許可する' })
    .click()
  await expect(
    page
      .getByTestId('person')
      .filter({ hasText: 'Asker' })
      .getByText('あなたをフォローしています'),
  ).toBeVisible()
  await list.getByRole('button', { name: '断る' }).click()
  await expect(asking).toHaveCount(0)
  expect(server.calls).toEqual([
    'vault',
    'PUT /followers/a',
    'DELETE /followers/b',
  ])
})

test('refuses to follow someone whose keys do not check out', async ({
  page,
}) => {
  const server = await mockServer(page, [
    { id: 'friend', name: 'Friend', following: 'none', follower: 'none' },
  ])
  // The server hands out another person's keys for them.
  server.keys.set('friend', await account('someone-else', 'x'))
  await open(page)
  await page.getByRole('button', { name: 'フォローする' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(server.calls).toEqual([])
})

test('a shelf not shared yet says so', async ({ page }) => {
  await mockServer(page, [
    { id: 'friend', name: 'Friend', following: 'asked', follower: 'none' },
  ])
  await page.route('**/api/v1/audiences', (route) =>
    route.fulfill({ json: { audiences: [] } }),
  )
  await page.goto('/people/friend')
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Friendさんの本棚' }),
  ).toBeVisible()
  await expect(
    page.getByText('フォローが許可されると、ここに本棚が表示されます。'),
  ).toBeVisible()
})

test('sets whether new books are public, and shows the own shelf', async ({
  page,
}) => {
  const server = await mockServer(page, [])
  await open(page)
  const toggle = page.getByRole('switch', {
    name: '新しく登録する本を公開にする',
  })
  // Private unless chosen.
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(toggle).toBeChecked()
  expect(server.calls).toEqual(['vault'])
  expect(JSON.stringify(server.account.vault)).not.toContain('public')

  await page.reload()
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(
    page.getByRole('switch', { name: '新しく登録する本を公開にする' }),
  ).toBeChecked()

  await page.getByRole('link', { name: 'フォロワーからの見え方を確認' }).click()
  await expect(page).toHaveURL(/\/people\/me$/)
  await expect(
    page.getByRole('heading', { name: 'ほかの人から見たあなた' }),
  ).toBeVisible()
})

test('another person’s page shows nothing of the last one', async ({
  page,
}) => {
  await mockServer(page, [
    { id: 'alice', name: 'Alice', following: 'asked', follower: 'none' },
    { id: 'bob', name: 'Bob', following: 'asked', follower: 'none' },
  ])
  await page.route('**/api/v1/audiences', (route) =>
    route.fulfill({ json: { audiences: [] } }),
  )
  await page.goto('/people/alice')
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Aliceさんの本棚' }),
  ).toBeVisible()
  // Bob's shelf never answers: the page must not keep Alice's.
  await page.route('**/api/v1/audiences', () => undefined)
  await page.evaluate(() => {
    history.pushState({}, '', '/people/bob')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(
    page.getByRole('heading', { name: 'Bobさんの本棚' }),
  ).toBeVisible()
  await expect(page.getByText('本棚を開いています…')).toBeVisible()
  await expect(page.getByText('Alice')).toHaveCount(0)
})

test('sleep records are private unless chosen', async ({ page }) => {
  await mockServer(page, [])
  await page.route('**/api/v1/sleep/settings', (route) =>
    route.fulfill({
      json: { dayStartHour: 5, prompt: false, bedtimeLock: false },
    }),
  )
  await open(page)
  await page.goto('/people/me')
  await expect(page.getByText('睡眠記録は非公開です。')).toBeVisible()
  await page.getByRole('link', { name: '睡眠の設定' }).click()
  await expect(page).toHaveURL(/\/settings\/sleep$/)
  const toggle = page.getByRole('switch', {
    name: '睡眠記録をフォロワーに公開する',
  })
  await expect(toggle).not.toBeChecked()
})
