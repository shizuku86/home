import { expect, test } from '@playwright/test'

for (const width of [390, 1280]) {
  test(`authenticated navigation works at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.route('**/api/auth/get-session*', (route) =>
      route.fulfill({
        json: {
          user: {
            id: 'test-user',
            name: 'Test',
            email: 'test@example.invalid',
          },
          session: {
            id: 'test-session',
            userId: 'test-user',
            expiresAt: '2099-01-01T00:00:00Z',
          },
        },
      }),
    )
    await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
    await page.goto('/library')
    const navigation = page.getByRole('navigation', {
      name: 'メインナビゲーション',
    })
    const libraryNavigation = page.getByRole('navigation', {
      name: '蔵書ナビゲーション',
    })
    await expect(
      navigation.getByRole('link', { name: '蔵書', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await libraryNavigation.getByRole('link', { name: '蔵書一覧' }).click()
    await expect(page).toHaveURL(/\/library#registered-books$/)
    await expect(
      page.getByRole('heading', { name: '登録済み' }),
    ).toBeInViewport()
    await libraryNavigation.getByRole('link', { name: '本を登録' }).click()
    await expect(page.getByLabel('ISBN・価格コードを読み取る')).toBeInViewport()
    await page.route('**/api/v1/books/test-book', (route) =>
      route.fulfill({ status: 404, json: { message: 'Not found' } }),
    )
    await page.goto('/library/test-book')
    await expect(
      navigation.getByRole('link', { name: '蔵書', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await libraryNavigation.getByRole('link', { name: '蔵書一覧' }).click()
    await expect(page).toHaveURL(/\/library#registered-books$/)
    await navigation.getByRole('link', { name: '日用品・食品' }).click()
    await expect(
      page.getByRole('heading', { name: '日用品・食品' }),
    ).toBeVisible()
    await expect(
      navigation.getByRole('link', { name: '日用品・食品' }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(libraryNavigation).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await navigation.getByRole('link', { name: 'ホーム', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)

    // The icon at the top right opens the profile, settings and sign-out.
    const account = page.getByRole('button', { name: 'アカウント' })
    const box = await account.boundingBox()
    expect(box && box.x + box.width).toBeGreaterThan(width - 80)
    expect(box?.y).toBeLessThan(60)
    await account.click()
    const menu = page.getByRole('navigation', { name: 'アカウントメニュー' })
    await expect(page.getByText('test@example.invalid')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(account).toBeFocused()
    // Pressing the icon again keeps it open; the menu has its own close.
    await account.dblclick()
    await expect(menu).toBeVisible()
    await page.getByRole('button', { name: '閉じる' }).click()
    await expect(menu).toHaveCount(0)
    await account.click()
    await menu.getByRole('link', { name: '設定' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(menu).toHaveCount(0)
    // Security lives under the settings.
    await page
      .getByRole('main')
      .getByRole('link', { name: /セキュリティ/ })
      .click()
    await expect(page).toHaveURL(/\/settings\/security$/)
    await expect(
      page
        .getByRole('navigation', { name: '設定ナビゲーション' })
        .getByRole('link', { name: 'セキュリティ' }),
    ).toHaveAttribute('aria-current', 'page')
    await page.getByRole('link', { name: '設定へ戻る' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)

    // Signing out from the menu goes to the login page.
    await page.route('**/api/auth/sign-out', (route) =>
      route.fulfill({ json: { success: true } }),
    )
    await account.click()
    await menu.getByRole('button', { name: 'ログアウト' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })
}

test('private navigation is hidden without a session', async ({ page }) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({ json: null }),
  )
  await page.goto('/library')
  await expect(page.getByRole('link', { name: 'ログインへ' })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
})
