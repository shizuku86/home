import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  createAccount,
  deriveLoginSecrets,
  loadSodium,
} from '../packages/e2ee/src/index'

// The login password also opens the keys (docs/e2ee-design.md 2.5), with
// real libsodium in the browser and here, against a mocked API that only
// stores what it is sent.

const email = 'home@example.invalid'
const password = 'correct horse battery staple'
const user = 'login-user'

type Account = ReturnType<typeof createAccount>['wire']

async function mockServer(
  page: Page,
  options: { legacy: boolean; account: Account | null; signedIn?: boolean },
) {
  const server = {
    legacy: options.legacy,
    signedIn: options.signedIn ?? false,
    account: options.account,
    /** What the server takes as the login password. */
    loginPassword: undefined as string | undefined,
    /** Every value sent as a login password, to sign in or to check it. */
    sent: [] as string[],
    marked: 0,
    /** Answer the record of a finished move with a server error. */
    failMark: false,
    /** Answer the next password check with a server error. */
    failCheck: false,
    bundlePuts: 0,
  }
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: server.signedIn
        ? {
            user: { id: user, name: 'Test', email },
            session: {
              id: 's',
              userId: user,
              expiresAt: '2099-01-01T00:00:00Z',
            },
          }
        : null,
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  // The records' places are not opened here (a mocked API).
  await page.route('**/api/v1/spaces/*', (route) =>
    route.fulfill({ status: 503, json: { error: 'Unavailable' } }),
  )
  await page.route('**/api/v1/login-scheme', (route) =>
    route.fulfill({ json: { legacy: server.legacy } }),
  )
  await page.route('**/api/v1/login-scheme/derived', (route) => {
    if (route.request().headers()['x-expected-user'] !== user)
      return route.fulfill({ status: 409, json: { error: 'user' } })
    if (server.failMark)
      return route.fulfill({ status: 500, json: { error: 'down' } })
    server.marked++
    server.legacy = false
    return route.fulfill({ status: 204 })
  })
  await page.route('**/api/auth/sign-in/email', (route) => {
    const body = route.request().postDataJSON() as { password: string }
    server.sent.push(body.password)
    if (body.password !== server.loginPassword)
      return route.fulfill({
        status: 401,
        json: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid' },
      })
    server.signedIn = true
    return route.fulfill({
      json: { redirect: false, token: 't', user: { id: user, email } },
    })
  })
  await page.route('**/api/auth/change-password', (route) => {
    const body = route.request().postDataJSON() as {
      currentPassword: string
      newPassword: string
    }
    server.sent.push(body.currentPassword, body.newPassword)
    if (server.failCheck) {
      server.failCheck = false
      return route.fulfill({ status: 500, json: { message: 'down' } })
    }
    if (body.currentPassword !== server.loginPassword)
      return route.fulfill({
        status: 400,
        json: { code: 'INVALID_PASSWORD', message: 'Invalid password' },
      })
    server.loginPassword = body.newPassword
    return route.fulfill({ json: { token: null, user: { id: user } } })
  })
  await page.route('**/api/v1/keys/me', (route) =>
    route.fulfill({ json: { account: server.account } }),
  )
  await page.route('**/api/v1/keys/me/bundle', (route) => {
    const { bundle } = route.request().postDataJSON() as {
      bundle: Account['bundles'][number]
    }
    server.bundlePuts++
    if (server.account)
      server.account = {
        ...server.account,
        bundles: server.account.bundles.map((stored) =>
          stored.kind === bundle.kind
            ? { ...bundle, revision: String(server.bundlePuts + 1) }
            : stored,
        ),
      }
    return route.fulfill({ json: { ok: true } })
  })
  return server
}

async function keysFor(unlockWith: string) {
  const sodium = await loadSodium()
  const created = createAccount(sodium, user, unlockWith, new Date())
  return {
    ...created.wire,
    bundles: created.wire.bundles.map((bundle) => ({
      ...bundle,
      revision: '1',
    })),
  }
}

async function derived() {
  return deriveLoginSecrets(await loadSodium(), email, password)
}

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('メールアドレス').fill(email)
  await page.getByLabel('パスワード').fill(password)
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
  await page.waitForURL((url) => url.pathname === '/')
}

test('a password login sends only the derived value and opens the keys', async ({
  page,
}) => {
  const secrets = await derived()
  const server = await mockServer(page, {
    legacy: false,
    account: await keysFor(secrets.unlock),
  })
  server.loginPassword = secrets.auth
  await signIn(page)
  expect(server.sent).toEqual([secrets.auth])
  // Inside the app (no reload): the keys open without asking.
  await page.evaluate(() => {
    history.pushState({}, '', '/settings/security')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('button', { name: 'キーを作る' })).toBeVisible()
  // Kept on this device: a reload asks nothing either.
  await page.reload()
  await expect(page.getByRole('button', { name: 'キーを作る' })).toBeVisible()
})

test('a wrong password is refused, and the password itself is never sent', async ({
  page,
}) => {
  const secrets = await derived()
  const server = await mockServer(page, { legacy: false, account: null })
  server.loginPassword = secrets.auth
  await page.goto('/login')
  await page.getByLabel('メールアドレス').fill(email)
  await page.getByLabel('パスワード').fill('correct horse battery stapel')
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(
    'メールアドレスまたはパスワードを確認してください。',
  )
  // One attempt, with a derived value.
  expect(server.sent).toHaveLength(1)
  expect(server.sent[0]).toMatch(/^[\w-]{43}$/)
})

test('an older account signs in once with the password, then moves', async ({
  page,
}) => {
  const secrets = await derived()
  const server = await mockServer(page, { legacy: true, account: null })
  server.loginPassword = password
  await signIn(page)
  // The derived value first; refused, then the password itself, then
  // changed to the derived value.
  expect(server.sent).toEqual([secrets.auth, password, password, secrets.auth])
  expect(server.loginPassword).toBe(secrets.auth)
  expect(server.marked).toBe(1)

  // Next time only the derived value is sent.
  server.signedIn = false
  server.sent = []
  await signIn(page)
  expect(server.sent).toEqual([secrets.auth])
})

test('keys guarded by an older master password move to the login password', async ({
  page,
}) => {
  const master = 'an older master phrase'
  const secrets = await derived()
  // Signed in with a passkey: this tab has no login password.
  const server = await mockServer(page, {
    legacy: false,
    signedIn: true,
    account: await keysFor(master),
  })
  server.loginPassword = secrets.auth
  await page.goto('/settings/security')
  await expect(
    page.getByRole('heading', { name: 'パスワードを入力してください' }),
  ).toBeVisible()
  await page.getByLabel('パスワード', { exact: true }).fill(master)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('button', { name: 'キーを作る' })).toBeVisible()
  // The master password is never sent to the server.
  expect(server.sent).toEqual([])

  const prompt = page.getByRole('heading', {
    name: 'ログインのパスワードを入力してください',
  })
  await expect(prompt).toBeVisible()
  // Typing the master password here is caught before it is sent.
  await page.getByLabel('ログインのパスワード').fill(master)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(
    '以前のマスターパスワードと同じです',
  )
  expect(server.sent).toEqual([])

  await page.getByLabel('ログインのパスワード').fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(prompt).toHaveCount(0)
  expect(server.sent).toEqual([secrets.auth, secrets.auth])
  expect(server.bundlePuts).toBe(1)

  // From now on the login password opens the keys, the master no longer.
  await page.getByRole('button', { name: '毎回聞く' }).click()
  await expect(page.getByTestId('holding-state')).toHaveText(
    '開くたびにパスワードを聞きます。',
  )
  await page.reload()
  await page.getByLabel('パスワード', { exact: true }).fill(master)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('パスワードが違います。')
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('button', { name: 'キーを作る' })).toBeVisible()
})

test('a lost record of the move never makes the password itself be sent', async ({
  page,
}) => {
  const secrets = await derived()
  const server = await mockServer(page, { legacy: true, account: null })
  server.loginPassword = password
  server.failMark = true
  await signIn(page)
  expect(server.loginPassword).toBe(secrets.auth)
  // The server still says "legacy", yet only the derived value is sent.
  expect(server.legacy).toBe(true)
  server.signedIn = false
  server.sent = []
  await signIn(page)
  expect(server.sent).toEqual([secrets.auth])
})

test('an outage while checking the password does not send the password itself', async ({
  page,
}) => {
  const master = 'an older master phrase'
  const secrets = await derived()
  // An older account, signed in with a passkey, keys under a master password.
  const server = await mockServer(page, {
    legacy: true,
    signedIn: true,
    account: await keysFor(master),
  })
  server.loginPassword = password
  await page.goto('/settings/security')
  await page.getByLabel('パスワード', { exact: true }).fill(master)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(
    page.getByRole('heading', {
      name: 'ログインのパスワードを入力してください',
    }),
  ).toBeVisible()
  server.failCheck = true
  await page.getByLabel('ログインのパスワード').fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(
    'ログインのパスワードを確認できませんでした。',
  )
  expect(server.sent).toEqual([secrets.auth, secrets.auth])

  // Once it answers: refused as derived, then moved with the password.
  server.sent = []
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(
    page.getByRole('heading', {
      name: 'ログインのパスワードを入力してください',
    }),
  ).toHaveCount(0)
  expect(server.sent).toEqual([
    secrets.auth,
    secrets.auth,
    password,
    secrets.auth,
  ])
  expect(server.loginPassword).toBe(secrets.auth)
})
