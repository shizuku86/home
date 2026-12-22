import { expect, test } from './support/fixtures'

// 新しいホーム（試作, docs/new-ui.md): its own frame, apart from the
// current pages, reached from the account menu.

test('the new home is opened from the account menu, in its own frame', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.goto('/settings')
  await page.getByRole('button', { name: 'アカウント' }).click()
  await page.getByRole('link', { name: '新しいホーム（試作）' }).click()
  await expect(page).toHaveURL(/\/new$/)
  await expect(
    page.getByRole('heading', { name: '新しいホーム', exact: true }),
  ).toBeVisible()
  // The current menu is not shown; the way back is.
  await expect(
    page.getByRole('navigation', { name: 'メインナビゲーション' }),
  ).toHaveCount(0)
  await page.getByRole('link', { name: 'いまの画面へ' }).click()
  await expect(
    page.getByRole('navigation', { name: 'メインナビゲーション' }),
  ).toBeVisible()
})

test('the new home asks a visitor to log in', async ({ page }) => {
  await page.goto('/new')
  await expect(page.getByRole('link', { name: /ログイン/ })).toBeVisible()
})
