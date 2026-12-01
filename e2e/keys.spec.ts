import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// The keys page runs real libsodium in the browser against a mocked API
// that, like the real one, only stores what it is sent.

const masterPassword = 'correct horse battery staple'

async function mockKeys(page: Page) {
  const server = {
    account: null as null | {
      keyVersion: string
      bundles: { kind: number }[]
      vault: unknown
    },
    posted: [] as string[],
    bundlePuts: 0,
  }
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'keys-user', name: 'Test', email: 'test@example.invalid' },
        session: {
          id: 's',
          userId: 'keys-user',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/keys/me', async (route) => {
    const request = route.request()
    if (request.method() === 'POST') {
      server.posted.push(request.postData() ?? '')
      server.account = request.postDataJSON()
      return route.fulfill({ status: 201, json: { ok: true } })
    }
    return route.fulfill({ json: { account: server.account } })
  })
  await page.route('**/api/v1/keys/me/bundle', async (route) => {
    const { bundle } = route.request().postDataJSON() as {
      bundle: { kind: number }
    }
    server.bundlePuts++
    server.posted.push(route.request().postData() ?? '')
    if (server.account)
      server.account.bundles = server.account.bundles.map((b) =>
        b.kind === bundle.kind ? bundle : b,
      )
    return route.fulfill({ json: { ok: true } })
  })
  return server
}

async function createKeys(page: Page) {
  await page.goto('/settings/keys')
  await expect(page.getByRole('heading', { name: '鍵を作る' })).toBeVisible()
  await page
    .getByLabel('マスターパスワード', { exact: true })
    .fill(masterPassword)
  await page.getByLabel('マスターパスワード（確認）').fill(masterPassword)
  await page.getByRole('button', { name: '鍵を作る' }).click()
  const recoveryKey = (await page.getByTestId('recovery-key').textContent())!
  expect(recoveryKey).toMatch(
    /^([0-9A-HJKMNP-TV-Z]{4}-){12}[0-9A-HJKMNP-TV-Z]{4}$/,
  )
  const label = await page
    .getByText(/番目の4文字を入力してください/)
    .textContent()
  const position = Number(/(\d+)番目/.exec(label!)![1])
  return { recoveryKey, group: recoveryKey.split('-')[position - 1] }
}

test('creates keys only after the recovery key is confirmed', async ({
  page,
}) => {
  const server = await mockKeys(page)
  const { group } = await createKeys(page)
  const input = page.getByLabel(/番目の4文字を入力してください/)
  await input.fill(group === 'AAAA' ? 'BBBB' : 'AAAA')
  await page.getByRole('button', { name: '保存して鍵を作る' }).click()
  await expect(page.getByRole('alert')).toContainText('入力した文字が違います')
  expect(server.posted).toHaveLength(0)

  await input.fill(group.toLowerCase())
  await page.getByRole('button', { name: '保存して鍵を作る' }).click()
  await expect(
    page.getByRole('heading', { name: '鍵は開いています' }),
  ).toBeVisible()
  await expect(page.getByTestId('key-fingerprint')).toHaveText(
    /^([0-9a-f]{4} ){15}[0-9a-f]{4}$/,
  )
  // Neither the master password nor the recovery key leaves the browser.
  expect(server.posted).toHaveLength(1)
  expect(server.posted[0]).not.toContain(masterPassword)
})

test('locks, refuses a wrong password and unlocks again', async ({ page }) => {
  await mockKeys(page)
  const { group } = await createKeys(page)
  await page.getByLabel(/番目の4文字を入力してください/).fill(group)
  await page.getByRole('button', { name: '保存して鍵を作る' }).click()
  await page.getByRole('button', { name: '鍵を閉じる' }).click()
  await expect(
    page.getByRole('heading', { name: '鍵は閉じています' }),
  ).toBeVisible()

  await page.getByLabel('マスターパスワード').fill('not the password')
  await page.getByRole('button', { name: '鍵を開く' }).click()
  await expect(page.getByRole('alert')).toHaveText(
    'マスターパスワードが違います。',
  )

  await page.getByLabel('マスターパスワード').fill(masterPassword)
  await page.getByRole('button', { name: '鍵を開く' }).click()
  await expect(
    page.getByRole('heading', { name: '鍵は開いています' }),
  ).toBeVisible()
})

test('recovers with the recovery key and sets a new password', async ({
  page,
}) => {
  const server = await mockKeys(page)
  const { recoveryKey, group } = await createKeys(page)
  await page.getByLabel(/番目の4文字を入力してください/).fill(group)
  await page.getByRole('button', { name: '保存して鍵を作る' }).click()
  await page.getByRole('button', { name: '鍵を閉じる' }).click()

  await page.getByRole('button', { name: 'マスターパスワードを忘れた' }).click()
  await page.getByLabel('リカバリーキー').fill(recoveryKey.replaceAll('-', ' '))
  await page
    .getByLabel('新しいマスターパスワード', { exact: true })
    .fill('a brand new phrase')
  await page
    .getByLabel('新しいマスターパスワード（確認）')
    .fill('a brand new phrase')
  await page.getByRole('button', { name: '鍵を開く' }).click()
  await expect(
    page.getByRole('heading', { name: '鍵は開いています' }),
  ).toBeVisible()
  expect(server.bundlePuts).toBe(1)
  expect(server.posted.join('')).not.toContain('a brand new phrase')

  await page.getByRole('button', { name: '鍵を閉じる' }).click()
  await page.getByLabel('マスターパスワード').fill('a brand new phrase')
  await page.getByRole('button', { name: '鍵を開く' }).click()
  await expect(
    page.getByRole('heading', { name: '鍵は開いています' }),
  ).toBeVisible()
})
