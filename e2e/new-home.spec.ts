import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'

// 新しいホーム（試作, docs/new-ui.md): its own frame, apart from the
// current pages, reached from the account menu.

test('the new home is opened from the old account menu, in its own frame', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.goto('/old/settings')
  await page.getByRole('button', { name: 'アカウント' }).click()
  await page.getByRole('link', { name: '新版へ' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(
    page.getByRole('heading', { name: 'ホーム', exact: true }),
  ).toBeVisible()
  // The current menu is not shown, nor a way back to it.
  await expect(
    page.getByRole('navigation', { name: 'メインナビゲーション' }),
  ).toHaveCount(0)
})

test('the new home asks a visitor to log in', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: /ログイン/ })).toBeVisible()
})

test('the person at the foot of the left column opens their profile', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const left = page.getByTestId('new-left')
  const me = left
    .getByRole('link', { name: /のプロフィール$/ })
    .locator('visible=true')
  await expect(me).toContainText(/@[a-z0-9_]{3,20}/)
  // The page and the two columns are cut apart by lines.
  await expect(page.getByTestId('new-right')).toBeVisible()
  await me.click()
  await expect(page).toHaveURL(/\/profile$/)
})

test('the accounts are switched from ⋯ on the capsule', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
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
    await page.goto('/')
    // On a phone, the accounts are at the top of the menu its icon opens.
    if (width < 640)
      await page.getByRole('button', { name: 'メニューを開く' }).click()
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
  await page.goto('/')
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

test('the new home has no footer, and only its middle scrolls', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  // Low enough for the page to scroll.
  await page.setViewportSize({ width: 1440, height: 400 })
  await page.goto('/')
  await expect(page.getByRole('contentinfo')).toHaveCount(0)
  // Where the code comes from is in the right column instead.
  const right = page.getByTestId('new-right')
  await expect(right.getByRole('link', { name: 'ソースコード' })).toBeVisible()
  const left = page.getByTestId('new-left')
  // Rounded: a scroll can leave them a fraction of a pixel off.
  const tops = async () =>
    [await left.boundingBox(), await right.boundingBox()].map(
      (box) => Math.round(box?.y ?? Number.NaN) + 0,
    )
  expect(await tops()).toEqual([0, 0])
  await page.mouse.wheel(0, 5000)
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0)
  await expect.poll(tops).toEqual([0, 0])
  await expect(
    page.getByRole('heading', { name: 'ホーム', exact: true }),
  ).toBeInViewport()
  // The old pages keep theirs.
  await page.goto('/old/settings')
  await expect(page.getByRole('contentinfo')).toBeVisible()
})

test('the new profile shows the account, its follows and its parts', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/profile')
  const profile = page.getByRole('main')
  await expect(profile.getByText(/^@[a-z0-9_]{3,20}$/)).toBeVisible()
  await expect(profile.getByText(/から使っています$/)).toBeVisible()
  await expect(profile.getByRole('link', { name: /フォロー中$/ })).toBeVisible()
  await expect(profile.getByRole('link', { name: /フォロワー$/ })).toBeVisible()
  const tabs = page.getByRole('navigation', { name: 'プロフィールの中身' })
  await expect(tabs.getByRole('link', { name: 'ひとりごと' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  // The shelf is the library's, from the menu: not a part of the profile.
  await expect(tabs.getByRole('link')).toHaveText([
    'ひとりごと',
    'いいね',
    'ブックマーク',
    '睡眠',
  ])
  await tabs.getByRole('link', { name: '睡眠' }).click()
  await expect(page).toHaveURL(/\/profile\?tab=sleep$/)
  await expect(tabs.getByRole('link', { name: '睡眠' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(profile.getByText(/^睡眠の記録は、ここに並べます/)).toBeVisible()
  // Edited in a window over the profile, as Twitter's.
  await profile.getByRole('button', { name: 'プロフィールを編集' }).click()
  const editing = page.getByRole('dialog', { name: 'プロフィールを編集' })
  await expect(editing.getByLabel('名前')).not.toHaveValue('')
  await editing.getByRole('button', { name: '閉じる' }).click()
  await expect(editing).toHaveCount(0)
  await page.getByRole('link', { name: 'ホームに戻る' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('the new profile follows the account chosen on ⋯', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  const persona = (
    id: string,
    name: string,
    handle: string,
    first: boolean,
    bio: string,
  ) => ({ id, name, handle, first, bio, iconUrl: null, public: !first })
  // An added account's ID, as the settings page takes it.
  const work = '6f1c2d3e-4a5b-4c6d-8e7f-00000000a001'
  await page.route(/\/api\/v1\/personas$/, (route) =>
    route.fulfill({
      json: {
        personas: [
          persona(owner.id, 'しずく', 'shizuku', true, ''),
          persona(work, '仕事', 'work_desk', false, '仕事用です'),
        ],
      },
    }),
  )
  // The follows of each account, told apart by the header asked with.
  await page.route(/\/api\/v1\/follows\/people$/, (route) => {
    const asWork = route.request().headers()['x-persona'] === work
    const person = (id: string) => ({
      id,
      name: id,
      following: 'accepted',
      follower: asWork ? 'accepted' : 'none',
    })
    return route.fulfill({
      json: { people: asWork ? [person('a')] : [person('a'), person('b')] },
    })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/profile')
  const profile = page.getByRole('main')
  await expect(profile.getByText('@shizuku', { exact: true })).toBeVisible()
  await expect(profile.getByText('自己紹介はまだありません。')).toBeVisible()
  await expect(
    profile.getByRole('link', { name: '2 フォロー中' }),
  ).toBeVisible()
  await expect(
    profile.getByRole('link', { name: '0 フォロワー' }),
  ).toBeVisible()
  const left = page.getByTestId('new-left')
  await left.getByRole('button', { name: 'アカウントを切り替える' }).click()
  await page.waitForTimeout(450)
  await page
    .getByRole('menu', { name: 'アカウント' })
    .getByRole('menuitemradio', { name: /仕事/ })
    .click()
  await expect(profile.getByText('@work_desk', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: '仕事', exact: true }),
  ).toBeVisible()
  await expect(profile.getByText('仕事用です')).toBeVisible()
  await expect(
    profile.getByRole('link', { name: '1 フォロー中' }),
  ).toBeVisible()
  await expect(
    profile.getByRole('link', { name: '1 フォロワー' }),
  ).toBeVisible()
  // An added account has no start date; its public page is shown.
  await expect(profile.getByText(/から使っています$/)).toHaveCount(0)
  await expect(
    profile.getByRole('link', { name: '公開ページ' }),
  ).toHaveAttribute('href', 'https://portfolio.shizuku86.com/@work_desk')
  // Editing reads the added account's own profile, not the main one's.
  await page.route(/\/api\/v1\/profiles\/me$/, (route) =>
    route.request().headers()['x-persona'] === work
      ? route.fulfill({
          json: { id: work, name: '仕事', bio: '仕事用です', iconUrl: null },
        })
      : route.fallback(),
  )
  await profile.getByRole('button', { name: 'プロフィールを編集' }).click()
  const editing = page.getByRole('dialog', { name: 'プロフィールを編集' })
  await expect(editing.getByLabel('名前')).toHaveValue('仕事')
  await expect(editing.getByLabel('自己紹介')).toHaveValue('仕事用です')
})

test('the menu down the left column opens each page', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const menu = page
    .getByTestId('new-left')
    .getByRole('navigation', { name: 'メニュー' })
  await expect(menu.getByRole('link')).toHaveText([
    'ホーム',
    '探す',
    '通知',
    'カレンダー',
    '生活',
    '蔵書',
    '日用品',
    '名言集',
    'ユーティリティ',
    '設定',
  ])
  await expect(menu.getByRole('link', { name: 'ホーム' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await menu.getByRole('link', { name: '蔵書' }).click()
  await expect(page).toHaveURL(/\/library$/)
  await expect(
    page.getByRole('heading', { name: '蔵書', exact: true }),
  ).toBeVisible()
  await expect(menu.getByRole('link', { name: '蔵書' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(menu.getByRole('link', { name: 'ホーム' })).not.toHaveAttribute(
    'aria-current',
  )
})

test('a menu item is pressed anywhere across the left column, as on Twitter', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const left = page.getByTestId('new-left')
  const menu = left.getByRole('navigation', { name: 'メニュー' })
  // Measured once the menu is drawn: before, there is nothing to measure.
  await expect(menu.getByRole('link', { name: '設定' })).toBeVisible()
  const [column, library] = await Promise.all([
    left.boundingBox(),
    menu.getByRole('link', { name: '蔵書' }).boundingBox(),
  ])
  // Each item, top to bottom, before the page changes.
  const items = await Promise.all(
    (await menu.getByRole('link').all()).map((link) => link.boundingBox()),
  )
  // Right of the name, near the column's edge.
  await page.mouse.click(
    column!.x + column!.width - 12,
    library!.y + library!.height / 2,
  )
  await expect(page).toHaveURL(/\/library$/)
  // Between two items, no gap is left unpressable.
  for (let index = 1; index < items.length; index++)
    expect(items[index]!.y).toBeLessThanOrEqual(
      items[index - 1]!.y + items[index - 1]!.height + 0.5,
    )
  // The round mark stays as wide as the icon and the name.
  const mark = menu
    .getByRole('link', { name: '蔵書' })
    .locator('> span')
    .first()
  expect((await mark.boundingBox())!.width).toBeLessThan(column!.width * 0.7)
})

test('the narrow left column keeps the menu as icons', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1000, height: 800 })
  await page.goto('/')
  const menu = page
    .getByTestId('new-left')
    .getByRole('navigation', { name: 'メニュー' })
  await menu.getByRole('link', { name: '探す' }).click()
  await expect(page).toHaveURL(/\/search$/)
  await expect(
    page.getByRole('heading', { name: '探す', exact: true }),
  ).toBeVisible()
})

test('on a phone the menu is across the foot', async ({ page, owner }) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  await expect(page.getByTestId('new-left')).toBeHidden()
  const menu = page
    .getByRole('navigation', { name: 'メニュー' })
    .locator('visible=true')
  // Five, from the left; the rest are in the menu slid in from the left.
  expect(
    await menu
      .getByRole('link')
      .evaluateAll((links) =>
        links.map((link) => link.getAttribute('aria-label')),
      ),
  ).toEqual(['ホーム', '探す', '生活', '通知', 'カレンダー'])
  // They fit side by side on a narrow phone, none over the next.
  await page.setViewportSize({ width: 360, height: 800 })
  const boxes = await menu
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => link.firstElementChild!.getBoundingClientRect()),
    )
  for (const [index, box] of boxes.entries()) {
    expect(box.right).toBeLessThanOrEqual(
      index + 1 < boxes.length ? boxes[index + 1].left + 0.5 : 360,
    )
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360)
  await page.setViewportSize({ width: 390, height: 800 })
  await menu.getByRole('link', { name: '通知' }).click()
  await expect(page).toHaveURL(/\/notifications$/)
  await expect(
    page.getByRole('heading', { name: '通知', exact: true }),
  ).toBeVisible()
  await menu.getByRole('link', { name: '生活' }).click()
  await expect(page).toHaveURL(/\/life$/)
  await expect(menu.getByRole('link', { name: '生活' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  // 設定 is only in the menu slid in from the left (new-phone.spec.ts).
  await expect(menu.getByRole('link', { name: '設定' })).toHaveCount(0)
})

test('on a phone, ← goes back without adding to the history', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/life')
  await page.getByRole('link', { name: /^食事/ }).click()
  await expect(page).toHaveURL(/\/life\/meals$/)
  const length = await page.evaluate(() => history.length)
  // ← steps back to 生活, as the browser's back, again and again.
  for (let round = 0; round < 3; round++) {
    await page.getByRole('link', { name: '生活に戻る' }).click()
    await expect(page).toHaveURL(/\/life$/)
    await page.goForward()
    await expect(page).toHaveURL(/\/life\/meals$/)
  }
  expect(await page.evaluate(() => history.length)).toBe(length)
  // Going back from here ends at 生活, and before it the page before.
  await page.goBack()
  await expect(page).toHaveURL(/\/life$/)
  // Opened by itself, ← takes the place of the page: going back after it
  // does not return to the page left.
  await page.goto('/life/meals')
  const fresh = await page.evaluate(() => history.length)
  await page.getByRole('link', { name: '生活に戻る' }).click()
  await expect(page).toHaveURL(/\/life$/)
  expect(await page.evaluate(() => history.length)).toBe(fresh)
})

test('the home shows the time to the second at the top of the right', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const clock = page.getByTestId('new-right').getByRole('region', {
    name: '時計',
  })
  const time = clock.locator('time span').first()
  await expect(time).toHaveText(/^\d{2}:\d{2}:\d{2}$/)
  const first = await time.textContent()
  await expect(time).not.toHaveText(first ?? '')
  await expect(clock).toContainText(/\d{4}年\d{1,2}月\d{1,2}日/)
  // Only the home has it.
  await page.goto('/library')
  await expect(page.getByRole('region', { name: '時計' })).toHaveCount(0)
})

test('the text size is chosen in the accessibility settings', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const body = () =>
    page
      .getByRole('main')
      .evaluate((main) => parseFloat(getComputedStyle(main).fontSize))
  await page.getByTestId('new-left').getByRole('link', { name: '設定' }).click()
  await page.getByRole('link', { name: /アクセシビリティ/ }).click()
  await expect(page).toHaveURL(/\/settings\/accessibility$/)
  const sizes = page.getByRole('group', { name: '文字の大きさ' })
  await expect(sizes.getByRole('radio', { name: '標準' })).toBeChecked()
  await expect.poll(body).toBeCloseTo(14)
  await sizes.getByText('とても大きい').click()
  await expect(sizes.getByRole('radio', { name: 'とても大きい' })).toBeChecked()
  await expect.poll(body).toBeCloseTo(17)
  // Kept on this device: the next page and a reload keep it.
  await page.reload()
  await expect(sizes.getByRole('radio', { name: 'とても大きい' })).toBeChecked()
  await page.getByTestId('new-left').getByRole('link', { name: '設定' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect.poll(body).toBeCloseTo(17)
  // The current pages are not changed by it.
  await page.goto('/settings')
  expect(
    await page.locator('body').evaluate((b) => getComputedStyle(b).fontSize),
  ).toBe('16px')
  // How the device is set up outlasts signing out and in again.
  await page.goto('/settings/security')
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.waitForURL('**/login')
  expect(
    await page.evaluate(() =>
      localStorage.getItem('shizuku86-device:new-ui:text-size'),
    ),
  ).toBe('"larger"')
})

test('the settings open on the right of their list', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/settings')
  const list = page.getByRole('list', { name: '設定の項目' })
  const right = page.getByTestId('new-right')
  await expect(right).toContainText('一覧から項目を選ぶと')
  await list.getByRole('link', { name: /アクセシビリティ/ }).click()
  await expect(page).toHaveURL(/\/settings\/accessibility$/)
  // The list stays, the item open marked; what it holds is on the right.
  await expect(
    list.getByRole('link', { name: /アクセシビリティ/ }),
  ).toHaveAttribute('aria-current', 'page')
  await expect(
    right.getByRole('heading', { name: 'アクセシビリティ' }),
  ).toBeVisible()
  await expect(right.getByRole('group', { name: '文字の大きさ' })).toBeVisible()
  await expect(page.getByRole('group', { name: '文字の大きさ' })).toHaveCount(1)
  await expect(page.getByRole('link', { name: '設定に戻る' })).toBeHidden()
  await list.getByRole('link', { name: /このサイトについて/ }).click()
  await expect(page).toHaveURL(/\/settings\/about$/)
  await expect(right.getByRole('link', { name: 'ソースコード' })).toBeVisible()
})

test('narrower, a setting opens alone with ← back to the list', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/settings/accessibility')
  await expect(
    page.getByRole('heading', { name: 'アクセシビリティ', level: 1 }),
  ).toBeVisible()
  await expect(page.getByRole('group', { name: '文字の大きさ' })).toBeVisible()
  await expect(page.getByRole('list', { name: '設定の項目' })).toBeHidden()
  // Chosen here too, though the page draws it twice.
  const sizes = page.getByRole('group', { name: '文字の大きさ' })
  await sizes.getByText('小さい').click()
  await expect(sizes.getByRole('radio', { name: '小さい' })).toBeChecked()
  await expect(sizes.getByRole('radio', { name: '標準' })).not.toBeChecked()
  await page.getByRole('link', { name: '設定に戻る' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('list', { name: '設定の項目' })).toBeVisible()
})

test('the library is wide in the middle, narrow on the right', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/library')
  const middle = await page.locator('main').locator('..').boundingBox()
  const right = page.getByTestId('new-right')
  expect(middle?.width).toBeGreaterThan(700)
  expect((await right.boundingBox())?.width).toBe(300)
  // The library's own right column: no footer.
  await expect(right.getByRole('link', { name: 'ソースコード' })).toHaveCount(0)
})

test('the columns are as wide as on Twitter', async ({ page, owner }) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  const widths = async () =>
    Promise.all(
      [
        page.getByTestId('new-left'),
        page.locator('main').locator('..'),
        page.getByTestId('new-right'),
      ].map(async (column) =>
        Math.round((await column.boundingBox())?.width ?? 0),
      ),
    )
  await page.goto('/')
  await expect.poll(widths).toEqual([260, 600, 390])
  // The settings: the middle narrow, the right wide.
  await page.goto('/settings')
  await expect.poll(widths).toEqual([260, 390, 600])
})

test('the left column stands in the same place on every page', async ({
  page,
  owner,
  library,
}) => {
  // Many pages at many widths, each opened afresh.
  test.setTimeout(120_000)
  // Enough books for the library to scroll, and a short page beside it.
  await library.addAll(
    Array.from({ length: 40 }, (_, i) => ({
      isbn: isbn(`978400000${String(i).padStart(3, '0')}`),
      title: `本 ${i}`,
      authors: [{ name: '著者', role: '著者' }],
      copies: [{ quantity: 1, acquisitionCondition: 'new' }],
    })),
  )
  await owner.enter(page, '/library')
  await expect(
    page.getByRole('list', { name: '本の一覧' }).getByRole('listitem').first(),
  ).toBeVisible()
  const pages = [
    '/',
    '/library',
    '/profile',
    '/settings',
    '/settings/accessibility',
    '/search',
    '/utilities',
    '/utilities/calculator',
    '/calendar',
    '/life/consult',
    '/connect/chatgpt',
    '/life/nutrients',
    '/life/reading',
  ]
  const left = () =>
    page
      .getByTestId('new-left')
      .evaluate((column) => Math.round(column.getBoundingClientRect().left))
  for (const width of [1920, 1440, 1280, 1100, 800]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const home = await left()
    for (const path of pages) {
      await page.goto(path)
      await expect(page.getByRole('main')).toBeVisible({ timeout: 15_000 })
      await expect.poll(left, { message: `${path} at ${width}px` }).toBe(home)
    }
  }
})
