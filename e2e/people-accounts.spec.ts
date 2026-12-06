import { expect, test } from '@playwright/test'
import type { Page, Request } from '@playwright/test'
import {
  accountId,
  createAccount,
  createPersonaKeys,
  deriveLoginSecrets,
  loadSodium,
  sealVault,
  toBase64,
} from '../packages/e2ee/src/index'

// みんな as an added account (docs/accounts-design.md A2-4, 案A): the
// account chosen acts with `X-Persona`, through a store of its own keys
// kept in the vault; the main account acts as before.

const email = 'me@example.invalid'
const password = 'correct horse battery staple'
const me = 'me'
const work = '11111111-1111-4111-8111-111111111111'

async function mockServer(page: Page) {
  const sodium = await loadSodium()
  const secrets = deriveLoginSecrets(sodium, email, password)
  const created = createAccount(sodium, me, secrets.unlock, new Date())
  // The vault already holds the added account's keys.
  const persona = createPersonaKeys(sodium, work, new Date())
  const sealed = sealVault(
    sodium,
    created.secrets.vaultKey,
    { userId: accountId(sodium, me), keyVersion: 1n, vaultVersion: 2n },
    JSON.stringify({ schema: 1, personas: { [work]: persona.entry } }),
  )
  const friend = createAccount(sodium, 'friend', 'whatever', new Date()).wire
  const server = {
    account: {
      ...created.wire,
      bundles: created.wire.bundles.map((b) => ({ ...b, revision: '1' })),
      vault: {
        version: '2',
        nonce: toBase64(sodium, sealed.nonce),
        ciphertext: toBase64(sodium, sealed.ciphertext),
      },
    },
    follows: [] as { path: string; method: string; persona?: string }[],
    following: new Map<string, string>(),
    personasFail: false,
    /** The added account's people list fails (as offline). */
    workPeopleFail: false,
    vaultWrites: 0,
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
    server.vaultWrites++
    return route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/v1/personas', (route) =>
    server.personasFail
      ? route.fulfill({ status: 500, json: { error: 'down' } })
      : route.fulfill({
          json: {
            personas: [
              {
                id: me,
                handle: 'me',
                name: 'メイン',
                bio: '',
                iconUrl: null,
                first: true,
              },
              {
                id: work,
                handle: 'work',
                name: '仕事用',
                bio: '',
                iconUrl: null,
                first: false,
              },
            ],
          },
        }),
  )
  const actingOf = (request: Request) => request.headers()['x-persona'] ?? me
  await page.route(/\/api\/v1\/follows\/.*/, (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1/follows', '')
    const acting = actingOf(request)
    if (path === '/people' && acting === work && server.workPeopleFail)
      return route.fulfill({ status: 500, json: { error: 'down' } })
    if (path === '/people')
      return route.fulfill({
        json: {
          people: [
            {
              id: 'friend',
              name: 'Friend',
              bio: '',
              iconUrl: null,
              following: server.following.get(acting) ?? 'none',
              follower: 'none',
            },
          ],
        },
      })
    if (path === '/people/friend/key') {
      const {
        keyVersion,
        signingPublicKey,
        receivingPublicKey,
        createdAt,
        signature,
      } = friend
      return route.fulfill({
        json: {
          keyVersion,
          signingPublicKey,
          receivingPublicKey,
          createdAt,
          signature,
        },
      })
    }
    server.follows.push({
      path,
      method: request.method(),
      persona: request.headers()['x-persona'],
    })
    server.following.set(acting, request.method() === 'PUT' ? 'asked' : 'none')
    return route.fulfill({ json: { ok: true } })
  })
  return server
}

test('follows as the account chosen, and as the main one again', async ({
  page,
}) => {
  const server = await mockServer(page)
  await page.goto('/people')
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()

  const choice = page.getByRole('radiogroup', { name: '使うアカウント' })
  await expect(choice.getByRole('radio', { name: 'メイン' })).toBeChecked()
  await expect(
    page.getByRole('heading', { name: 'あなたの本棚' }),
  ).toBeVisible()

  await choice.getByText('仕事用').click()
  await expect(choice.getByRole('radio', { name: '仕事用' })).toBeChecked()
  await expect(
    page.getByRole('heading', { name: 'このアカウントの本棚' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'フォローする' }).click()
  await expect(
    page.getByRole('button', { name: '申請中（取り消す）' }),
  ).toBeVisible()
  expect(server.follows).toEqual([
    { path: '/following/friend', method: 'PUT', persona: work },
  ])

  // Kept for the tab; the main account has not asked.
  await page.reload()
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(choice.getByRole('radio', { name: '仕事用' })).toBeChecked()
  await choice.getByText('メイン').click()
  await page.getByRole('button', { name: 'フォローする' }).click()
  await expect(
    page.getByRole('button', { name: '申請中（取り消す）' }),
  ).toBeVisible()
  expect(server.follows.at(-1)).toEqual({
    path: '/following/friend',
    method: 'PUT',
    persona: undefined,
  })
})

test('an account chosen in the tab that cannot be confirmed acts as none', async ({
  page,
}) => {
  const server = await mockServer(page)
  server.personasFail = true
  // Chosen earlier in this tab.
  await page.addInitScript((id) => {
    sessionStorage.setItem('shizuku86:acting-account:me', JSON.stringify(id))
  }, work)
  await page.goto('/people')
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(
    '選んでいたアカウントを確かめられませんでした',
  )
  // Not the main account meanwhile: nobody listed, nothing to press.
  await expect(page.getByRole('button', { name: 'フォローする' })).toHaveCount(
    0,
  )
  expect(server.follows).toEqual([])
})

test('shares the sleep records with an added account only when chosen', async ({
  page,
}) => {
  const server = await mockServer(page)
  await page.route('**/api/v1/sleep/settings', (route) =>
    route.fulfill({
      json: { dayStartHour: 5, prompt: false, bedtimeLock: false },
    }),
  )
  await page.goto('/settings/sleep')
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  const box = page
    .getByRole('group', { name: 'ほかのアカウントのフォロワーにも見せる' })
    .getByRole('checkbox', { name: '仕事用' })
  await expect(box).not.toBeChecked()
  await box.click()
  await expect(page.getByRole('status')).toContainText('見せます')
  await expect(box).toBeChecked()
  // Taken away: nothing was shared yet (no follower), so it just goes.
  await box.click()
  await expect(page.getByRole('status')).toContainText('見えなくなりました')
  await expect(box).not.toBeChecked()
})
