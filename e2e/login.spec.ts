import { deriveLoginSecrets, loadSodium } from '../packages/e2ee/src/index'
import { CookieJar } from './support/cookie-jar'
import { expect, test } from './support/fixtures'
import type { Owner } from './support/owner'
import type { Page } from '@playwright/test'

// The login password also opens the keys (docs/e2ee-design.md 2.5),
// against the real API: the browser sends only a value derived from it.

/** The login form's sign-in requests, as sent. */
function signIns(page: Page) {
  const sent: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/auth/sign-in/email'))
      sent.push((request.postDataJSON() as { password: string }).password)
  })
  return sent
}

async function logIn(page: Page, owner: Owner, password = owner.password) {
  // Signed out on the page (the test keeps its own session).
  owner.backend.browser = new CookieJar()
  await page.goto('/login')
  await page.getByLabel('メールアドレス').fill(owner.email)
  await page.getByLabel('パスワード').fill(password)
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
}

test('a password login sends only the derived value and opens the keys', async ({
  page,
  owner,
}) => {
  const secrets = deriveLoginSecrets(
    await loadSodium(),
    owner.email,
    owner.password,
  )
  const sent = signIns(page)
  await logIn(page, owner)
  await page.waitForURL((url) => url.pathname === '/')
  expect(sent).toEqual([secrets.auth])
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
  owner,
}) => {
  const sent = signIns(page)
  await logIn(page, owner, `${owner.password}x`)
  await expect(page.getByRole('alert')).toHaveText(
    'メールアドレスまたはパスワードを確認してください。',
  )
  // One attempt, with a derived value.
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatch(/^[\w-]{43}$/)
  expect(sent[0]).not.toContain(owner.password)
})
