import { expect, test } from './support/fixtures'
import type { Owner } from './support/owner'
import type { Page } from '@playwright/test'

// A forgotten password is got past with the kept key wherever the new UI
// asks for it, not only in 設定 › セキュリティ (no trip to the old pages).

async function keepKeyAndAskEachTime(page: Page, owner: Owner) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/settings/security')
  const right = page.getByTestId('new-right')
  await right
    .getByRole('region', { name: 'パスワードを忘れたときのキー' })
    .getByRole('button', { name: 'キーを作る' })
    .click()
  const made = page.getByRole('dialog', { name: '新しいキー' })
  const recoveryKey = (await made.getByTestId('recovery-key').textContent())!
  await made.getByRole('button', { name: '控えました' }).click()
  const device = right.getByRole('region', { name: 'この端末' })
  await device.getByText('毎回聞く', { exact: true }).click()
  await expect(device.getByTestId('holding-state')).toHaveText(
    '開くたびにパスワードを聞きます。',
  )
  return recoveryKey
}

async function recover(page: Page, owner: Owner, recoveryKey: string) {
  const forgot = page.getByRole('dialog', { name: 'パスワードを忘れたとき' })
  await forgot.getByLabel('パスワードを忘れたときのキー').fill(recoveryKey)
  await forgot.getByLabel('いまのパスワード').fill(owner.password)
  await forgot.getByRole('button', { name: '続ける' }).click()
  await expect(forgot).toHaveCount(0)
}

for (const width of [390, 1440]) {
  test(`a closed page offers the kept key at ${width}px`, async ({
    page,
    owner,
  }) => {
    const recoveryKey = await keepKeyAndAskEachTime(page, owner)
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/quotes')
    await expect(page.getByLabel('パスワード', { exact: true })).toBeVisible()
    // No way out to the old pages any more.
    await expect(page.getByRole('link', { name: /旧版/ })).toHaveCount(0)
    await page.getByRole('button', { name: 'パスワードを忘れた' }).click()
    await recover(page, owner, recoveryKey)
    await expect(page.getByPlaceholder('心に残った言葉')).toBeVisible()
  })
}

test('the timer offers the kept key too', async ({ page, owner }) => {
  const recoveryKey = await keepKeyAndAskEachTime(page, owner)
  await page.goto('/utilities/timer')
  await page.getByRole('button', { name: 'パスワードを忘れた' }).click()
  await recover(page, owner, recoveryKey)
  await expect(
    page.getByRole('button', { name: 'パスワードを忘れた' }),
  ).toHaveCount(0)
})
