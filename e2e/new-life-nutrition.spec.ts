import { addDays, today } from '../apps/web/src/lib/calendar/calendar-days'
import { expect, test } from './support/fixtures'
import { Food } from './support/food'

// 栄養素: a day's in all and over days, from the meals recorded. A food
// that does not say a nutrient is never taken for one without it.

const item = (name: string, nutrients?: Record<string, number>) => ({
  itemId: null,
  name,
  quantity: 1,
  unit: '個',
  price: null,
  nutrients,
})

for (const width of [390, 1440]) {
  test(`a day's nutrients in all, and over days, at ${width}px`, async ({
    page,
    owner,
  }) => {
    const food = await Food.of(owner)
    const now = today()
    const meal = (daysAgo: number, content: string, ...items: object[]) =>
      food.add('meals', {
        content,
        amount: 0,
        recordedOn: addDays(now, -daysAgo),
        items,
      })
    await meal(0, '昼食', item('弁当', { energy: 700, vitaminK: 12 }))
    await meal(0, '夕食', item('カレー', { energy: 800 }))
    await meal(1, '', item('パン', { energy: 300 }), item('スープ'))
    await meal(3, '', item('定食', { energy: 1100 }))
    await meal(12, '', item('そば', { energy: 5000 }))
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/life/meals')
    const main = page.getByRole('main')
    await main.getByRole('link', { name: '1日の栄養素・グラフ' }).click()
    await expect(page).toHaveURL(/\/life\/nutrients$/)

    const total = main.getByRole('region', { name: '1日の合計' })
    await expect(total.getByRole('region', { name: '基本' })).toContainText(
      '1,500kcal',
    )
    // Of two foods, one says it.
    await expect(
      total.getByRole('region', { name: '脂溶性ビタミン' }),
    ).toContainText('2品中1品の分')

    const chart = main.getByRole('group', { name: '日ごとのエネルギー' })
    await expect(chart.getByRole('img')).toHaveCount(7)
    const trend = main.getByRole('region', { name: '日ごとの移り変わり' })
    // (1500 + 1100) / 2: the day with a food not known is not in it.
    await expect(trend.getByText('平均 1,300kcal')).toBeVisible()
    await expect(trend.getByText(/^色の薄い棒は/)).toBeVisible()
    await chart.getByRole('img', { name: /300kcal/ }).click()
    await expect(trend.locator('figcaption')).toContainText(
      '300kcal（2品中1品の分）',
    )

    // 30 days reach the one before; as a table too.
    await trend.getByText('30日').click()
    await expect(chart.getByRole('img')).toHaveCount(30)
    await trend.getByText('表', { exact: true }).click()
    const table = trend.getByRole('table', { name: '日ごとのエネルギー' })
    await expect(table.getByRole('row')).toHaveCount(31)
    await expect(table).toContainText('5,000kcal')
    await expect(table).toContainText('記録なし')

    await trend.getByLabel('栄養素').selectOption({ label: 'ビタミンK' })
    await expect(
      trend.getByRole('table', { name: '日ごとのビタミンK' }),
    ).toContainText('不明')
    await trend.getByLabel('栄養素').selectOption({ label: 'ビタミンE' })
    await expect(trend).toContainText('この栄養素が分かる記録はありません。')

    // Another day; one without a record says so.
    await main.getByLabel('日付').fill(addDays(now, -3))
    await expect(total).toContainText('1,100kcal')
    await main.getByLabel('日付').fill(addDays(now, -5))
    await expect(total).toContainText('この日の食事の記録はありません。')
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}
