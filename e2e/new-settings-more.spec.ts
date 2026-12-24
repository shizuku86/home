import type { Page } from '@playwright/test'

import { expect, test } from './support/fixtures'

// 言語, セキュリティ and 制御 in the new settings (試作), against the real
// API; the passkey endpoints are answered here.

interface Passkey {
  id: string
  name: string
}

async function mockPasskeys(page: Page, passkeys: Passkey[]) {
  const server = { passkeys, calls: [] as string[] }
  await page.route('**/api/auth/passkey/list-user-passkeys*', (route) =>
    route.fulfill({
      json: server.passkeys.map((passkey) => ({
        ...passkey,
        userId: 'owner',
        createdAt: '2026-12-01T00:00:00.000Z',
      })),
    }),
  )
  await page.route('**/api/auth/passkey/update-passkey', (route) => {
    const { id, name } = route.request().postDataJSON() as Passkey
    server.calls.push(`update ${id} ${name}`)
    server.passkeys = server.passkeys.map((passkey) =>
      passkey.id === id ? { ...passkey, name } : passkey,
    )
    return route.fulfill({ json: { id, name } })
  })
  await page.route('**/api/auth/passkey/delete-passkey', (route) => {
    const { id } = route.request().postDataJSON() as { id: string }
    server.calls.push(`delete ${id}`)
    server.passkeys = server.passkeys.filter((passkey) => passkey.id !== id)
    return route.fulfill({ json: { status: true } })
  })
  return server
}

test('the new settings list 言語, セキュリティ and 制御', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/new/settings')
  const list = page.getByRole('list', { name: '設定の項目' })
  await expect(list.getByRole('link')).toHaveText([
    /^アクセシビリティ/,
    /^言語/,
    /^プロフィール/,
    /^アカウント/,
    /^招待/,
    /^蔵書・本棚/,
    /^生活/,
    /^セキュリティ/,
    /^制御/,
    /^このサイトについて/,
  ])
  await list.getByRole('link', { name: /^言語/ }).click()
  await expect(page).toHaveURL(/\/new\/settings\/language$/)
  const right = page.getByTestId('new-right')
  const japanese = right.getByRole('radio', { name: '日本語' })
  await expect(japanese).toBeChecked()
  // Choosing the language shown changes nothing.
  await right.getByText('日本語', { exact: true }).click()
  await expect(page).toHaveURL(/\/new\/settings\/language$/)
  await expect(japanese).toBeChecked()
})

test('制御 holds and frees the devices from the settings', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/new/settings/control')
  const right = page.getByTestId('new-right')
  const state = right.getByTestId('control-state')
  await expect(state).toHaveText('いまは制御していません。')
  await right.getByRole('button', { name: '制御する' }).click()
  await expect(state).toHaveText('いまは制御しています。')
  // Each button does only its own thing: pressed again, still held.
  await right.getByRole('button', { name: '制御する' }).click()
  await expect(state).toHaveText('いまは制御しています。')
  await page.reload()
  await expect(state).toHaveText('いまは制御しています。')
  await right.getByRole('button', { name: '解除する' }).click()
  await expect(state).toHaveText('いまは制御していません。')
})

test('セキュリティ: this device, the recovery key and the passkeys', async ({
  page,
  owner,
}) => {
  const server = await mockPasskeys(page, [
    { id: 'pk1', name: '自宅PC' },
    { id: 'pk2', name: 'iPhone' },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/settings/security')
  const right = page.getByTestId('new-right')

  // This device: asked each time, or not.
  const device = right.getByRole('region', { name: 'この端末' })
  const holding = device.getByTestId('holding-state')
  await expect(holding).toHaveText('次からはパスワードを聞きません。')
  await device.getByText('毎回聞く', { exact: true }).click()
  await expect(holding).toHaveText('開くたびにパスワードを聞きます。')
  await device.getByText('聞かない', { exact: true }).click()
  await expect(holding).toHaveText('次からはパスワードを聞きません。')

  // The recovery key: shown in its own window, saved by 控えました.
  const recovery = right.getByRole('region', {
    name: 'パスワードを忘れたときのキー',
  })
  await recovery.getByRole('button', { name: 'キーを作る' }).click()
  const made = page.getByRole('dialog', { name: '新しいキー' })
  await expect(made.getByTestId('recovery-key')).toHaveText(
    /^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{2}$/,
  )
  await made.getByRole('button', { name: '控えました' }).click()
  await expect(made).toHaveCount(0)
  await expect(recovery.getByRole('status')).toHaveText(
    '保存しました。前に作ったキーは使えなくなりました。',
  )

  // The passkeys: renamed and deleted, each in its own window.
  const passkeys = right.getByRole('region', { name: 'Passkey' })
  await passkeys.getByRole('button', { name: '自宅PCの名前を変更' }).click()
  const naming = page.getByRole('dialog', { name: 'Passkey の名前' })
  await naming.getByLabel('名前').fill('仕事用のMac')
  await naming.getByRole('button', { name: '名前を保存' }).click()
  await expect(naming).toHaveCount(0)
  await expect(passkeys.getByRole('status')).toHaveText('名前を変更しました。')
  await expect(passkeys.getByText('仕事用のMac')).toBeVisible()
  await passkeys.getByRole('button', { name: 'iPhoneを削除' }).click()
  const asking = page.getByRole('dialog', { name: 'Passkey を削除しますか？' })
  await asking.getByRole('button', { name: '削除する' }).click()
  await expect(asking).toHaveCount(0)
  await expect(passkeys.getByRole('status')).toHaveText(
    'Passkey を削除しました。',
  )
  await expect(passkeys.getByRole('listitem')).toHaveCount(1)
  expect(server.calls).toEqual(['update pk1 仕事用のMac', 'delete pk2'])

  // ログアウト goes to the login page.
  await right
    .getByRole('region', { name: 'アカウント' })
    .getByRole('button', { name: 'ログアウト' })
    .click()
  await expect(page).toHaveURL(/\/login/)
})

test('セキュリティ: a forgotten password is got past with the kept key', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/settings/security')
  const right = page.getByTestId('new-right')
  // A key made and kept; this device asks each time from now on.
  await right
    .getByRole('region', { name: 'パスワードを忘れたときのキー' })
    .getByRole('button', { name: 'キーを作る' })
    .click()
  const made = page.getByRole('dialog', { name: '新しいキー' })
  const recoveryKey = await made.getByTestId('recovery-key').textContent()
  await made.getByRole('button', { name: '控えました' }).click()
  await expect(made).toHaveCount(0)
  const device = right.getByRole('region', { name: 'この端末' })
  await device.getByText('毎回聞く', { exact: true }).click()
  await expect(device.getByTestId('holding-state')).toHaveText(
    '開くたびにパスワードを聞きます。',
  )

  // Opened again: the password is asked, or the key with the password now.
  await page.reload()
  await right.getByRole('button', { name: 'パスワードを忘れた' }).click()
  const forgot = page.getByRole('dialog', { name: 'パスワードを忘れたとき' })
  await forgot
    .getByLabel('パスワードを忘れたときのキー')
    .fill(recoveryKey ?? '')
  await forgot.getByLabel('いまのパスワード').fill(owner.password)
  await forgot.getByRole('button', { name: '続ける' }).click()
  await expect(forgot).toHaveCount(0)
  await expect(device.getByTestId('holding-state')).toBeVisible()
  await expect(
    right.getByRole('button', { name: 'パスワードを忘れた' }),
  ).toHaveCount(0)
})
