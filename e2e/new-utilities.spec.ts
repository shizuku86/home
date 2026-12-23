import { expect, test } from './support/fixtures'

// The new UI's ユーティリティ (docs/new-ui.md): small tools, the list in the
// middle and the one open on the right.

const wide = { width: 1440, height: 900 }

test('the tools are opened from the menu, over the settings', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize(wide)
  await page.goto('/new')
  await page
    .getByTestId('new-left')
    .getByRole('link', { name: 'ユーティリティ' })
    .click()
  await expect(page).toHaveURL(/\/new\/utilities$/)
  const list = page.getByRole('list', { name: 'ユーティリティの一覧' })
  await expect(list.getByRole('link')).toHaveCount(6)
  for (const name of [
    '電卓',
    'タイマー',
    'ストップウォッチ',
    '単位の変換',
    '日付の計算',
    '文字数',
  ]) {
    await list.getByRole('link', { name }).click()
    await expect(
      page.getByRole('heading', { name, exact: true, level: 2 }),
    ).toBeVisible()
    await expect(list.getByRole('link', { name })).toHaveAttribute(
      'aria-current',
      'page',
    )
  }
  // One there is not opens the list.
  await page.goto('/new/utilities/nothing')
  await expect(page).toHaveURL(/\/new\/utilities$/)
})

test('the calculator is pressed or typed into, and keeps its formula', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize(wide)
  await page.goto('/new/utilities')
  const list = page.getByRole('list', { name: 'ユーティリティの一覧' })
  await list.getByRole('link', { name: '電卓' }).click()
  const shown = page.getByTestId('calculator-formula')
  const keys = page.getByRole('group', { name: '電卓のボタン' })
  await expect(keys).toBeVisible()
  // Typed right after opening: Enter is =, not the link again.
  await page.keyboard.type('0.1+0.2')
  await expect(shown).toHaveText('0.1+0.2')
  await expect(page.getByRole('status', { name: '計算の結果' })).toHaveText(
    '= 0.3',
  )
  await page.keyboard.press('Enter')
  await expect(shown).toHaveText('0.3')
  await expect(page.getByRole('list', { name: '履歴' })).toContainText(
    '0.1+0.2 = 0.3',
  )
  // Pressed, then Enter: = again, not the key pressed last.
  await keys.getByRole('button', { name: '掛ける' }).click()
  await keys.getByRole('button', { name: '5' }).click()
  await page.keyboard.press('Enter')
  await expect(shown).toHaveText('1.5')
  // It is still there after another tool.
  await list.getByRole('link', { name: '文字数' }).click()
  await page.getByLabel('数える文章').fill('12 あ')
  await list.getByRole('link', { name: '電卓' }).click()
  await expect(shown).toHaveText('1.5')
  await keys.getByRole('button', { name: '割る' }).click()
  await keys.getByRole('button', { name: '0' }).click()
  await keys.getByRole('button', { name: '計算する' }).click()
  await expect(page.getByText('0 では割れません。')).toBeVisible()
  await keys.getByRole('button', { name: 'すべて消す' }).click()
  await expect(shown).toHaveText('0')
})

test('the stopwatch keeps counting on another page', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize(wide)
  await page.goto('/new/utilities/stopwatch')
  const time = page.getByTestId('stopwatch-time')
  await expect(time).toHaveText('00:00.00')
  await page.getByRole('button', { name: '開始' }).click()
  await page.getByRole('button', { name: 'ラップ' }).click()
  const menu = page.getByTestId('new-left')
  await menu.getByRole('link', { name: '設定' }).click()
  await menu.getByRole('link', { name: 'ユーティリティ' }).click()
  await page.getByRole('link', { name: 'ストップウォッチ' }).click()
  await expect(page.getByText('ラップ 1')).toBeVisible()
  await expect(page.getByRole('button', { name: '開始' })).toBeDisabled()
  await page.getByRole('button', { name: '一時停止' }).click()
  await page.getByRole('button', { name: 'リセット' }).click()
  await expect(time).toHaveText('00:00.00')
})

test('a timer rings on any page of the new UI', async ({ page, owner }) => {
  await owner.enter(page, '/new/utilities/timer')
  await page.setViewportSize(wide)
  await page.getByLabel('秒').fill('2')
  await page.getByLabel('名前（任意）').fill('お茶')
  await page.getByRole('button', { name: '開始' }).click()
  await expect(page.getByRole('listitem', { name: 'お茶' })).toBeVisible()
  // A double press on a usual length starts one timer.
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: '3分', exact: true }).dblclick()
  await expect(page.getByRole('listitem', { name: '3分' })).toHaveCount(1)

  await page.getByTestId('new-left').getByRole('link', { name: '設定' }).click()
  const alert = page.getByRole('dialog', { name: 'タイマー' })
  await expect(alert).toBeVisible({ timeout: 8000 })
  await expect(alert).toContainText('お茶')
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await page.mouse.click(5, 5)
  await expect(alert).toBeVisible()
  await alert.getByRole('button', { name: '止める' }).click()
  await expect(alert).toBeHidden()
  await page.goBack()
  await expect(page.getByRole('listitem', { name: '3分' })).toHaveCount(1)
  await expect(page.getByRole('listitem', { name: 'お茶' })).toHaveCount(0)
})

test('units, dates and letters are worked out as they are typed', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  // On a phone: the tool alone, with ← back to the list.
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/new/utilities/units')
  await page.getByLabel('種類').selectOption('温度')
  await page.getByLabel('数', { exact: true }).fill('１００')
  await expect(
    page.getByRole('list', { name: '変換した結果' }).getByRole('listitem'),
  ).toHaveText(['華氏（℉）212', 'ケルビン（K）373.15'])
  await page.getByLabel('数', { exact: true }).fill('abc')
  await expect(page.getByRole('alert')).toHaveText('数字で入力してください。')

  await page.getByRole('link', { name: 'ユーティリティに戻る' }).click()
  await page.getByRole('link', { name: '日付の計算' }).click()
  await page.getByLabel('始まりの日').fill('2026-12-23')
  await page.getByLabel('終わりの日').fill('2027-01-01')
  await expect(page.getByText('9日', { exact: true })).toBeVisible()
  await expect(page.getByText('1週間と2日')).toBeVisible()
  await page.getByLabel('もとの日').fill('2026-01-31')
  await page.getByLabel('数', { exact: true }).fill('1')
  await page.getByText('か月', { exact: true }).click()
  await expect(page.getByText('2026年2月28日(土)')).toBeVisible()

  await page.getByRole('link', { name: 'ユーティリティに戻る' }).click()
  await page.getByRole('link', { name: '文字数' }).click()
  await page.getByLabel('数える文章').fill('あ い\nう')
  await expect(
    page.getByText('文字数（改行を除く）').locator('..'),
  ).toContainText('4')
})

test('a key held on one timer ringing does not answer the next', async ({
  page,
  owner,
}) => {
  const endsAt = Date.now() - 1000
  await owner.changeVault((vault) => ({
    ...vault,
    clock: {
      alarms: [],
      presets: [],
      timers: ['お茶', '洗濯'].map((name) => ({
        id: name,
        name,
        length: 1000,
        left: 1000,
        endsAt,
      })),
    },
  }))
  await owner.enter(page, '/new/utilities/timer')
  const alert = page.getByRole('dialog', { name: 'タイマー' })
  await expect(alert).toContainText('お茶')
  await page.waitForTimeout(500)
  await alert.getByRole('button', { name: '止める' }).focus()
  await page.keyboard.down('Enter')
  await expect(alert).toContainText('洗濯')
  // The browser focuses a button of the new window; the key is still down.
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(80)
    await page.keyboard.down('Enter')
  }
  await page.keyboard.up('Enter')
  await page.waitForTimeout(300)
  await expect(alert).toContainText('洗濯')
  await alert.getByRole('button', { name: '止める' }).click()
  await expect(alert).toBeHidden()
})

test('what is typed while a timer is being saved stays', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/new/utilities/timer')
  await page.getByLabel('分', { exact: true }).fill('5')
  await page.getByLabel('名前（任意）').fill('お茶')
  // Every write waits, also those making the records' places after the first
  // unlock, which come before the timer's.
  await page.route('**/api/v1/keys/me/vault', async (route) => {
    await new Promise((done) => setTimeout(done, 200))
    await route.fallback()
  })
  await page.getByRole('button', { name: '開始' }).click()
  await page.getByLabel('名前（任意）').fill('洗濯')
  await expect(page.getByRole('listitem', { name: 'お茶' })).toBeVisible({
    timeout: 15_000,
  })
  await page.waitForTimeout(300)
  await expect(page.getByLabel('名前（任意）')).toHaveValue('洗濯')
})
