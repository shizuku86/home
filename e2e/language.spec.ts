import { expect, test } from './support/fixtures'

// 設定 → 言語: the languages written are offered, each named in itself.

test('the language is chosen in 設定, each named in its own language', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.goto('/settings')
  await page.getByRole('main').getByRole('link', { name: /^言語/ }).click()
  await expect(page).toHaveURL(/\/settings\/language$/)
  await expect(page.getByRole('heading', { name: '言語' })).toBeVisible()
  const japanese = page.getByRole('radio', { name: '日本語' })
  await expect(japanese).toBeChecked()
  // Choosing the language shown changes nothing.
  await japanese.click()
  await expect(page).toHaveURL(/\/settings\/language$/)
  await expect(japanese).toBeChecked()
})
