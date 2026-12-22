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
    page.getByRole('heading', { name: 'ホーム', exact: true }),
  ).toBeVisible()
  // The current menu is not shown; the way back is.
  await expect(
    page.getByRole('navigation', { name: 'メインナビゲーション' }),
  ).toHaveCount(0)
  await page.getByRole('link', { name: 'いまの画面へ' }).first().click()
  await expect(
    page.getByRole('navigation', { name: 'メインナビゲーション' }),
  ).toBeVisible()
})

test('the new home asks a visitor to log in', async ({ page }) => {
  await page.goto('/new')
  await expect(page.getByRole('link', { name: /ログイン/ })).toBeVisible()
})

test('the person at the foot of the left column opens their profile', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/new')
  const left = page.getByTestId('new-left')
  const me = left
    .getByRole('link', { name: /のプロフィール$/ })
    .locator('visible=true')
  await expect(me).toContainText(/@[a-z0-9_]{3,20}/)
  // The page and the two columns are cut apart by lines.
  await expect(page.getByTestId('new-right')).toBeVisible()
  await me.click()
  await expect(page).toHaveURL(/\/people\/me$/)
})

test('the accounts are switched from ⋯ on the capsule', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/new')
  const left = page.getByTestId('new-left')
  await left.getByRole('button', { name: 'アカウントを切り替える' }).click()
  const list = page.getByRole('menu', { name: 'アカウント' })
  await expect(list).toBeVisible()
  const items = list.getByRole('menuitemradio')
  await expect(items.first()).toHaveAttribute('aria-checked', 'true')
  // Nothing is taken at once after opening: not a key, not a press outside.
  await page.keyboard.press('Escape')
  await expect(list).toBeVisible()
  await page.waitForTimeout(450)
  // The arrow keys move between the accounts; Escape closes.
  await page.keyboard.press('End')
  await expect(items.last()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(items.first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(
    left.getByRole('button', { name: 'アカウントを切り替える' }),
  ).toBeFocused()
  await expect(list).toHaveCount(0)
  await left.getByRole('button', { name: 'アカウントを切り替える' }).click()
  await expect(list).toBeVisible()
  await page.getByRole('heading', { name: 'ホーム', exact: true }).click()
  await expect(list).toBeVisible()
  await page.waitForTimeout(450)
  await page.getByRole('heading', { name: 'ホーム', exact: true }).click()
  await expect(list).toHaveCount(0)
})

for (const width of [390, 1000])
  test(`the accounts are switched on a narrower screen too, at ${width}px`, async ({
    page,
    owner,
  }) => {
    owner.signInBrowser()
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/new')
    await page
      .getByRole('button', { name: 'アカウントを切り替える' })
      .locator('visible=true')
      .click()
    const list = page.getByRole('menu', { name: 'アカウント' })
    await expect(list).toBeInViewport()
    await expect(list.getByRole('menuitemradio').first()).toBeFocused()
  })

test('choosing an account in the list acts as it', async ({ page, owner }) => {
  owner.signInBrowser()
  const persona = (
    id: string,
    name: string,
    handle: string,
    first: boolean,
  ) => ({
    id,
    name,
    handle,
    first,
    bio: '',
    iconUrl: null,
    public: false,
  })
  // The accounts only: what acting as one reads is not looked at here.
  await page.route(/\/api\/v1\/personas$/, (route) =>
    route.fulfill({
      json: {
        personas: [
          persona(owner.id, 'しずく', 'shizuku', true),
          persona('work', '仕事', 'work_desk', false),
        ],
      },
    }),
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/new')
  const left = page.getByTestId('new-left')
  const me = left
    .getByRole('link', { name: /のプロフィール$/ })
    .locator('visible=true')
  await expect(me).toContainText('@shizuku')
  await left.getByRole('button', { name: 'アカウントを切り替える' }).click()
  const list = page.getByRole('menu', { name: 'アカウント' })
  // A press at once after opening is not taken (a double click's second).
  await list.getByRole('menuitemradio', { name: /仕事/ }).click()
  await expect(list).toBeVisible()
  await page.waitForTimeout(450)
  await list.getByRole('menuitemradio', { name: /仕事/ }).click()
  await expect(list).toHaveCount(0)
  await expect(me).toContainText('@work_desk')
  await left.getByRole('button', { name: 'アカウントを切り替える' }).click()
  await expect(
    list.getByRole('menuitemradio', { name: /仕事/ }),
  ).toHaveAttribute('aria-checked', 'true')
})
