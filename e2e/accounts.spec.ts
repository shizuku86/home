import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  accountId,
  checkPublicKeys,
  createAccount,
  deriveLoginSecrets,
  loadSodium,
} from '../packages/e2ee/src/index'

// The accounts page (docs/accounts-design.md A2): adding an account keeps
// its keys in the vault before the server hears of it; IDs follow the
// rules; the main account stays. Real libsodium, against a mocked API.

const email = 'me@example.invalid'
const password = 'correct horse battery staple'
const me = 'me'

type Persona = {
  id: string
  handle: string
  name: string
  bio: string
  iconUrl: null
  first: boolean
  public: boolean
}

async function mockServer(page: Page) {
  const sodium = await loadSodium()
  const secrets = deriveLoginSecrets(sodium, email, password)
  const created = createAccount(sodium, me, secrets.unlock, new Date())
  const server = {
    account: {
      ...created.wire,
      bundles: created.wire.bundles.map((b) => ({ ...b, revision: '1' })),
    },
    personas: [
      {
        id: me,
        handle: 'u0123456789',
        name: 'Me',
        bio: '',
        iconUrl: null,
        first: true,
        public: false,
      },
    ] as Persona[],
    calls: [] as string[],
    taken: new Set(['taken_id']),
    listFails: false,
  }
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
  // The records' places are not opened here (a mocked API).
  await page.route('**/api/v1/spaces/*', (route) =>
    route.fulfill({ status: 503, json: { error: 'Unavailable' } }),
  )
  await page.route('**/api/v1/keys/me', (route) =>
    route.fulfill({ json: { account: server.account } }),
  )
  await page.route('**/api/v1/keys/me/vault', (route) => {
    const body = route.request().postDataJSON() as {
      expectedVersion: string
      vault: typeof server.account.vault
    }
    if (server.account.vault.version !== body.expectedVersion)
      return route.fulfill({ status: 409, json: { error: 'changed' } })
    server.account = { ...server.account, vault: body.vault }
    server.calls.push('vault')
    return route.fulfill({ json: { ok: true } })
  })
  await page.route(/\/api\/v1\/personas(\/.*)?$/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1/personas', '')
    if (request.method() === 'GET')
      return server.listFails
        ? route.fulfill({ status: 500, json: { error: 'down' } })
        : route.fulfill({ json: { personas: server.personas } })
    if (request.headers()['x-expected-user'] !== me)
      return route.fulfill({ status: 400, json: { error: 'no' } })
    server.calls.push(`${request.method()} ${path || '/'}`)
    if (request.method() === 'POST') {
      const body = request.postDataJSON() as {
        id: string
        name: string
        handle: string
        key: {
          signingPublicKey: string
          receivingPublicKey: string
          createdAt: string
          signature: string
        }
      }
      if (server.taken.has(body.handle))
        return route.fulfill({ status: 409, json: { error: 'taken' } })
      // The keys are certified for the new account's own ID.
      checkPublicKeys(sodium, accountId(sodium, body.id), {
        keyVersion: '1',
        ...body.key,
      })
      server.personas.push({
        id: body.id,
        handle: body.handle,
        name: body.name,
        bio: '',
        iconUrl: null,
        first: false,
        public: false,
      })
      return route.fulfill({ status: 201, json: { ok: true } })
    }
    const visibility = /^\/([^/]+)\/visibility$/.exec(path)
    if (visibility) {
      const { public: shown } = request.postDataJSON() as { public: boolean }
      server.personas = server.personas.map((p) =>
        p.id === visibility[1] ? { ...p, public: shown } : p,
      )
      return route.fulfill({ json: { ok: true } })
    }
    const handle = /^\/([^/]+)\/handle$/.exec(path)
    if (handle) {
      const { handle: next } = request.postDataJSON() as { handle: string }
      if (server.taken.has(next))
        return route.fulfill({ status: 409, json: { error: 'taken' } })
      server.personas = server.personas.map((p) =>
        p.id === handle[1] ? { ...p, handle: next } : p,
      )
      return route.fulfill({ json: { ok: true } })
    }
    const id = path.slice(1)
    server.personas = server.personas.filter((p) => p.id !== id)
    return route.fulfill({ json: { ok: true } })
  })
  return server
}

async function open(page: Page) {
  await page.goto('/old/settings/accounts')
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'アカウントを追加' }),
  ).toBeEnabled()
}

test('adds an account: its keys are kept before the server hears of it', async ({
  page,
}) => {
  const server = await mockServer(page)
  await open(page)
  const list = page.getByRole('list', { name: 'アカウント' })
  await expect(list.getByText('メイン')).toBeVisible()
  // The main account cannot be deleted.
  await expect(list.getByRole('button', { name: '削除' })).toHaveCount(0)

  await page.getByRole('button', { name: 'アカウントを追加' }).click()
  const dialog = page.getByRole('dialog', { name: 'アカウントを追加' })
  await dialog.getByLabel('表示名').fill('仕事用')
  const add = dialog.getByRole('button', { name: '追加する' })
  for (const bad of ['ab', 'Work', 'a-b']) {
    await dialog.getByLabel('ID').fill(bad)
    await expect(add).toBeDisabled()
  }
  // A taken ID: refused, and the keys made for it leave the vault again.
  await dialog.getByLabel('ID').fill('taken_id')
  await add.click()
  await expect(dialog.getByRole('alert')).toContainText('ほかで使われています')
  expect(server.calls).toEqual(['vault', 'POST /', 'vault'])

  await dialog.getByLabel('ID').fill('work_1')
  await add.click()
  await expect(dialog).toBeHidden()
  await expect(list.getByText('@work_1')).toBeVisible()
  expect(server.calls.slice(3)).toEqual(['vault', 'POST /'])
})

test('changes an ID, and deletes an added account', async ({ page }) => {
  const server = await mockServer(page)
  server.personas.push({
    id: '11111111-1111-4111-8111-111111111111',
    handle: 'work',
    name: '仕事用',
    bio: '',
    iconUrl: null,
    first: false,
    public: false,
  })
  await open(page)
  const list = page.getByRole('list', { name: 'アカウント' })
  await expect(list.getByText('@u0123456789')).toBeVisible()

  await list.getByRole('button', { name: 'IDを変える' }).first().click()
  const change = page.getByRole('dialog', { name: 'Me のIDを変える' })
  await change.getByLabel('ID').fill('taken_id')
  await change.getByRole('button', { name: '保存する' }).click()
  await expect(change.getByRole('alert')).toContainText('ほかで使われています')
  await change.getByLabel('ID').fill('shizuku')
  await change.getByRole('button', { name: '保存する' }).click()
  await expect(change).toBeHidden()
  await expect(list.getByText('@shizuku')).toBeVisible()

  await list.getByRole('button', { name: '削除' }).click()
  const remove = page.getByRole('dialog', { name: '仕事用 を削除' })
  await expect(remove).toContainText('記録（蔵書や睡眠など）は消えません')
  await remove.getByRole('button', { name: '削除する' }).click()
  await expect(remove).toBeHidden()
  await expect(list.getByText('仕事用')).toBeHidden()
  expect(server.calls.filter((c) => c.startsWith('DELETE'))).toEqual([
    'DELETE /11111111-1111-4111-8111-111111111111',
  ])
})

test('a change that went through closes its window, even if the list does not load', async ({
  page,
}) => {
  const server = await mockServer(page)
  await open(page)
  await page.getByRole('button', { name: 'アカウントを追加' }).click()
  const dialog = page.getByRole('dialog', { name: 'アカウントを追加' })
  await dialog.getByLabel('表示名').fill('仕事用')
  await dialog.getByLabel('ID').fill('work_2')
  server.listFails = true
  await dialog.getByRole('button', { name: '追加する' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('alert')).toContainText('時間をおいて')
  // Made once: no second attempt with other keys.
  expect(server.calls.filter((c) => c === 'POST /')).toHaveLength(1)
  server.listFails = false
  await page.reload()
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByText('@work_2')).toBeVisible()
})

test('edits an added account’s profile as that account', async ({ page }) => {
  const server = await mockServer(page)
  const work = '11111111-1111-4111-8111-111111111111'
  server.personas.push({
    id: work,
    handle: 'work',
    name: '仕事用',
    bio: '',
    iconUrl: null,
    first: false,
    public: false,
  })
  const saved: { persona?: string; body: unknown }[] = []
  await page.route('**/api/v1/profiles/me', (route) => {
    const request = route.request()
    const persona = request.headers()['x-persona']
    if (request.method() === 'PUT') {
      saved.push({ persona, body: request.postDataJSON() })
      return route.fulfill({ json: { ok: true } })
    }
    return route.fulfill({
      json:
        persona === work
          ? { id: work, name: '仕事用', bio: '', iconUrl: null }
          : { id: me, name: 'Me', bio: '', iconUrl: null },
    })
  })
  await open(page)
  const list = page.getByRole('list', { name: 'アカウント' })
  await list
    .getByRole('listitem')
    .filter({ hasText: '仕事用' })
    .getByRole('link', { name: 'プロフィール' })
    .click()
  await expect(
    page.getByRole('heading', { name: '追加したアカウントのプロフィール' }),
  ).toBeVisible()
  await expect(page.getByLabel('表示名')).toHaveValue('仕事用')
  await page.getByLabel('表示名').fill('仕事の顔')
  await page.getByLabel('自己紹介').fill('本の話')
  await page.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByRole('status')).toHaveText('保存しました。')
  expect(saved).toEqual([
    { persona: work, body: { name: '仕事の顔', bio: '本の話' } },
  ])
  // The main account's own page edits it, not the added one.
  await page.getByRole('link', { name: 'アカウントへ戻る' }).click()
  await list
    .getByRole('listitem')
    .filter({ hasText: 'メイン' })
    .getByRole('link', { name: 'プロフィール' })
    .click()
  await expect(
    page.getByRole('heading', { name: 'プロフィール' }),
  ).toBeVisible()
  await expect(page.getByLabel('表示名')).toHaveValue('Me')
})

test('makes an account public for anyone, and private again', async ({
  page,
}) => {
  const server = await mockServer(page)
  await open(page)
  const list = page.getByRole('list', { name: 'アカウント' })
  await list.getByRole('button', { name: '公開の設定' }).click()
  const dialog = page.getByRole('dialog', { name: 'Me の公開の設定' })
  const save = dialog.getByRole('button', { name: '保存する' })
  // Nothing to save until the choice changes.
  await expect(save).toBeDisabled()
  await expect(dialog).toContainText('睡眠の記録は見えません')
  await expect(dialog).toContainText('「公開」にした本')
  await dialog.getByRole('radio', { name: '誰でも' }).check()
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(list.getByText('公開中')).toBeVisible()
  await expect(
    list.getByRole('link', {
      name: 'https://portfolio.shizuku86.com/@u0123456789',
    }),
  ).toBeVisible()
  expect(server.calls).toContain(`PUT /${me}/visibility`)

  await list.getByRole('button', { name: '公開の設定' }).click()
  await dialog.getByRole('radio', { name: '承認したフォロワーだけ' }).check()
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(list.getByText('公開中')).toBeHidden()
})
