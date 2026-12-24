import { expect, test } from './support/fixtures'

for (const width of [390, 1280]) {
  test(`authenticated navigation works at ${width}px`, async ({
    page,
    owner,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await owner.enter(page, '/old/library')
    // The list is read first: the link jumps to it.
    await expect(page.getByText('0冊のタイトルを登録中')).toBeVisible()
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
    await expect(page).toHaveURL(/\/old\/library#registered-books$/)
    await expect(
      page.getByRole('heading', { name: '登録済み' }),
    ).toBeInViewport()
    await libraryNavigation.getByRole('link', { name: '本を登録' }).click()
    await expect(page.getByLabel('ISBN・価格コードを読み取る')).toBeInViewport()
    // A book that is not there.
    await page.goto('/old/library/test-book')
    await expect(
      navigation.getByRole('link', { name: '蔵書', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await libraryNavigation.getByRole('link', { name: '蔵書一覧' }).click()
    await expect(page).toHaveURL(/\/old\/library#registered-books$/)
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
    await expect(page).toHaveURL(/\/old$/)

    // The icon at the top right opens the profile, settings and sign-out.
    const account = page.getByRole('button', { name: 'アカウント' })
    const box = await account.boundingBox()
    expect(box && box.x + box.width).toBeGreaterThan(width - 80)
    expect(box?.y).toBeLessThan(60)
    await account.click()
    const menu = page.getByRole('navigation', { name: 'アカウントメニュー' })
    await expect(page.getByText(owner.email)).toBeVisible()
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
    await expect(page).toHaveURL(/\/old\/settings$/)
    await expect(menu).toHaveCount(0)
    // Security lives under the settings.
    await page
      .getByRole('main')
      .getByRole('link', { name: /セキュリティ/ })
      .click()
    await expect(page).toHaveURL(/\/old\/settings\/security$/)
    await expect(
      page
        .getByRole('navigation', { name: '設定ナビゲーション' })
        .getByRole('link', { name: 'セキュリティ' }),
    ).toHaveAttribute('aria-current', 'page')
    await page.getByRole('link', { name: '設定へ戻る' }).click()
    await expect(page).toHaveURL(/\/old\/settings$/)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)

    // Signing out from the menu goes to the login page.
    await account.click()
    await menu.getByRole('button', { name: 'ログアウト' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })
}

test('private navigation is hidden without a session', async ({
  page,
  backend,
}) => {
  expect(backend).toBeDefined()
  await page.goto('/old/library')
  await expect(page.getByRole('link', { name: 'ログインへ' })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
})
