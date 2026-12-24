import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  createAccount,
  deriveLoginSecrets,
  loadSodium,
} from '../packages/e2ee/src/index'

// A passkey login also opens the keys (docs/e2ee-design.md 2.6), with
// Chromium's virtual authenticator (PRF enabled), real libsodium, and a
// mocked API that only stores what it is sent.

const email = 'home@example.invalid'
const password = 'correct horse battery staple'
const user = 'passkey-user'

async function virtualPasskey(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      ctap2Version: 'ctap2_1',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      hasPrf: true,
      automaticPresenceSimulation: true,
    },
  })
  // Registered as the settings page does: PRF enabled from the start.
  await page.goto('/login')
  return page.evaluate(async () => {
    const credential = (await navigator.credentials.create({
      publicKey: {
        rp: { id: 'localhost', name: 'test' },
        user: {
          id: new TextEncoder().encode('passkey-user'),
          name: 'home@example.invalid',
          displayName: 'Test',
        },
        challenge: new Uint8Array(32),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: {
          residentKey: 'required',
          userVerification: 'required',
        },
        extensions: { prf: {} },
      },
    })) as PublicKeyCredential
    return credential.id
  })
}

async function mockServer(page: Page, unlock: string) {
  const sodium = await loadSodium()
  const created = createAccount(sodium, user, unlock, new Date())
  const server = {
    signedIn: false,
    account: {
      ...created.wire,
      bundles: created.wire.bundles.map((b) => ({ ...b, revision: '1' })),
    },
    wrapped: new Map<string, unknown>(),
    passwordChecks: 0,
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
  await page.route('**/api/auth/passkey/generate-authenticate-options', (r) =>
    r.fulfill({
      json: {
        challenge: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        rpId: 'localhost',
        allowCredentials: [],
        userVerification: 'required',
        timeout: 60000,
      },
    }),
  )
  await page.route('**/api/auth/passkey/verify-authentication', (route) => {
    server.signedIn = true
    return route.fulfill({
      json: { session: { id: 's', userId: user }, user: { id: user, email } },
    })
  })
  await page.route('**/api/auth/sign-out', (route) => {
    server.signedIn = false
    return route.fulfill({ json: { success: true } })
  })
  await page.route('**/api/auth/change-password', (route) => {
    server.passwordChecks++
    return route.fulfill({ json: { token: null, user: { id: user } } })
  })
  await page.route('**/api/v1/keys/me', (route) =>
    route.fulfill({ json: { account: server.account } }),
  )
  await page.route('**/api/v1/keys/me/passkey/*', (route) => {
    const id = decodeURIComponent(
      new URL(route.request().url()).pathname.split('/').pop()!,
    )
    if (route.request().method() === 'PUT') {
      server.wrapped.set(id, route.request().postDataJSON())
      return route.fulfill({ json: { ok: true } })
    }
    const row = server.wrapped.get(id)
    return row
      ? route.fulfill({ json: row })
      : route.fulfill({ status: 404, json: { error: 'none' } })
  })
  return server
}

async function passkeyLogin(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Passkey でログイン' }).click()
  await page.waitForURL((url) => url.pathname === '/')
  // Inside the app (no reload): the tab keeps what the passkey gave.
  await page.evaluate(() => {
    history.pushState({}, '', '/old/settings/security')
    dispatchEvent(new PopStateEvent('popstate'))
  })
}

test('after one password entry, a passkey login alone opens the keys', async ({
  page,
}) => {
  const secrets = deriveLoginSecrets(await loadSodium(), email, password)
  const server = await mockServer(page, secrets.unlock)
  const credentialId = await virtualPasskey(page)

  // First passkey login: this passkey wraps nothing yet, so the password
  // is asked for once, and then the passkey wraps the keys.
  await passkeyLogin(page)
  await expect(
    page.getByRole('heading', { name: 'パスワードを入力してください' }),
  ).toBeVisible()
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('button', { name: 'キーを作る' })).toBeVisible()
  await expect.poll(() => server.wrapped.has(credentialId)).toBe(true)
  // Neither the password nor the PRF output is in what was stored.
  const stored = JSON.stringify(server.wrapped.get(credentialId))
  expect(stored).not.toContain(password)
  expect(stored).not.toContain(secrets.unlock)

  // Sign out (the keys kept on this device are erased), then a passkey
  // login alone opens them.
  await page.goto('/old/settings/security')
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.waitForURL('**/login')
  await passkeyLogin(page)
  await expect(page.getByRole('button', { name: 'キーを作る' })).toBeVisible()
  expect(server.passwordChecks).toBe(0)
})

test('a passkey row for keys the account no longer has asks for the password', async ({
  page,
}) => {
  const secrets = deriveLoginSecrets(await loadSodium(), email, password)
  const server = await mockServer(page, secrets.unlock)
  const credentialId = await virtualPasskey(page)
  server.wrapped.set(credentialId, {
    keyVersion: '1',
    nonce: 'A'.repeat(32),
    ciphertext: 'B'.repeat(200),
  })
  await passkeyLogin(page)
  await expect(
    page.getByRole('heading', { name: 'パスワードを入力してください' }),
  ).toBeVisible()
  await page.getByLabel('パスワード', { exact: true }).fill(password)
  await page.getByRole('button', { name: '続ける', exact: true }).click()
  await expect(page.getByRole('button', { name: 'キーを作る' })).toBeVisible()
  // Wrapped again, correctly this time.
  await expect
    .poll(() => JSON.stringify(server.wrapped.get(credentialId)))
    .not.toContain('BBBB')
})
