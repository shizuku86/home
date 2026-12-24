import { expect, test } from './support/fixtures'

// 設定 → 言語: the languages written are offered, each named in itself.

test('the language is chosen in 設定, each named in its own language', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.goto('/old/settings')
  await page.getByRole('main').getByRole('link', { name: /^言語/ }).click()
  await expect(page).toHaveURL(/\/old\/settings\/language$/)
  await expect(page.getByRole('heading', { name: '言語' })).toBeVisible()
  const japanese = page.getByRole('radio', { name: '日本語' })
  await expect(japanese).toBeChecked()
  // Choosing the language shown changes nothing.
  await japanese.click()
  await expect(page).toHaveURL(/\/old\/settings\/language$/)
  await expect(japanese).toBeChecked()
})

test('a language not written is shown in Japanese, on the server too', async ({
  page,
  context,
  owner,
}) => {
  owner.signInBrowser()
  const url = new URL(
    test.info().project.use.baseURL ?? 'http://localhost:3000',
  )
  await context.addCookies([
    { name: 'shizuku86-language', value: 'xx', url: url.origin },
  ])
  const answer = await page.request.get('/settings/language')
  expect(await answer.text()).toContain('<html lang="ja"')
  await page.goto('/old/settings/language')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(page.getByRole('radio', { name: '日本語' })).toBeChecked()
})
