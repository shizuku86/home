import { expect, test } from './support/fixtures'

// 睡眠 in the new UI (試作), opened from 生活's right column, against the
// real API: the records kept encrypted in the health records' space.

test('睡眠: opened from 生活, added and edited in a window, a nap, deleted after asking', async ({
  page,
  owner,
  sleep,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/life')
  await page
    .getByTestId('new-right')
    .getByRole('navigation', { name: '記録' })
    .getByRole('link', { name: /睡眠/ })
    .click()
  await expect(page).toHaveURL(/\/new\/life\/sleep$/)
  const main = page.getByRole('main')
  await expect(
    main.getByText('記録はありません。', { exact: true }),
  ).toBeVisible()

  // Added from おやすみ and its length; おはよう follows.
  await main.getByRole('button', { name: '睡眠を追加' }).click()
  const form = page.getByRole('dialog', { name: '睡眠を追加' })
  await form.getByLabel('おやすみの時刻').fill('23:30')
  await form.getByLabel('おやすみの日付').fill('2026-11-07')
  await form.getByLabel('睡眠時間（時間）').fill('7')
  await form.getByLabel('睡眠時間（分）').fill('15')
  await expect(form.getByLabel('おはようの時刻')).toHaveValue('06:45')
  await expect(form.getByLabel('おはようの日付')).toHaveValue('2026-11-08')
  await form.getByRole('button', { name: '保存する' }).click()
  await expect(form).toHaveCount(0)
  await expect(main.getByText('記録しました。')).toBeVisible()
  const list = main.getByRole('list', { name: '睡眠の一覧' })
  const night = list.getByRole('listitem')
  await expect(night).toHaveCount(1)
  await expect(night).toContainText('7時間15分')
  expect(await sleep.list()).toEqual([
    expect.objectContaining({
      sleptAt: new Date(2026, 10, 7, 23, 30).toISOString(),
      wokeAt: new Date(2026, 10, 8, 6, 45).toISOString(),
    }),
  ])

  // A time still to come is refused in the window.
  await night.getByRole('button', { name: /の睡眠を編集$/ }).click()
  const edit = page.getByRole('dialog', { name: '睡眠を編集' })
  await expect(edit.getByLabel('おやすみの時刻')).toHaveValue('23:30')
  await edit.getByLabel('おはようの日付').fill('2099-01-01')
  await edit.getByRole('button', { name: '保存する' }).click()
  await expect(edit.getByRole('alert')).toHaveText(
    'まだ来ていない時刻は記録できません。',
  )
  await edit.getByLabel('おはようの日付').fill('2026-11-08')
  await edit.getByLabel('おはようの時刻').fill('07:00')
  await edit.getByRole('button', { name: '保存する' }).click()
  await expect(edit).toHaveCount(0)
  await expect(night).toContainText('7時間30分')

  // A nap, by its checkbox.
  // It follows the saved record, so it is ticked once saved.
  const nap = night.getByRole('checkbox', { name: /の睡眠は昼寝$/ })
  await nap.click()
  await expect(nap).toBeChecked()
  await expect(main.getByText('昼寝にしました。')).toBeVisible()
  expect((await sleep.list())[0]).toEqual(
    expect.objectContaining({ nap: true }),
  )

  // Deleted after asking.
  await night.getByRole('button', { name: '削除' }).click()
  const asking = page.getByRole('dialog', { name: /の睡眠を削除しますか？$/ })
  await asking.getByRole('button', { name: '削除する' }).click()
  await expect(asking).toHaveCount(0)
  await expect(
    main.getByText('記録はありません。', { exact: true }),
  ).toBeVisible()
  expect(await sleep.list()).toEqual([])

  await page.getByRole('link', { name: '生活に戻る' }).click()
  await expect(page).toHaveURL(/\/new\/life$/)
})

test('a waking time recorded alone is joined to the night before', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.add({ sleptAt: new Date(2026, 10, 7, 23, 0).toISOString() })
  await sleep.add({ wokeAt: new Date(2026, 10, 8, 6, 30).toISOString() })
  await owner.enter(page, '/new/life/sleep')
  const list = page.getByRole('list', { name: '睡眠の一覧' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await list.getByRole('button', { name: '前のおやすみとまとめる' }).click()
  await expect(page.getByText('ひとつの記録にまとめました。')).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list.getByRole('listitem')).toContainText('7時間30分')
})

test('a phone finds 睡眠 under the day', async ({ page, owner }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/new/life')
  await page
    .getByRole('main')
    .getByRole('navigation', { name: '記録' })
    .getByRole('link', { name: /睡眠/ })
    .click()
  await expect(page).toHaveURL(/\/new\/life\/sleep$/)
})

test('分析: the averages, the naps apart, and a bar per day', async ({
  page,
  owner,
  sleep,
}) => {
  // Two nights ago 23:00 to yesterday 07:00, and a nap yesterday.
  const at = (daysAgo: number, hour: number) => {
    const date = new Date()
    date.setDate(date.getDate() - daysAgo)
    date.setHours(hour, 0, 0, 0)
    return date.toISOString()
  }
  await sleep.add({ sleptAt: at(2, 23), wokeAt: at(1, 7) })
  await sleep.add({ sleptAt: at(1, 13), wokeAt: at(1, 14), nap: true })
  await owner.enter(page, '/new/life/sleep')
  const analysis = page.getByRole('region', { name: '分析' })
  await expect(analysis).toContainText('平均睡眠時間8時間00分')
  await expect(analysis).toContainText('平均の就寝23:00')
  await expect(analysis).toContainText('平均の起床7:00')
  await expect(analysis).toContainText('記録した日1/7日')
  await expect(analysis.getByTestId('sleep-naps')).toContainText(
    '1回・合わせて1時間00分',
  )
  await expect(
    analysis.getByRole('img', { name: '日ごとの睡眠時間' }),
  ).toBeVisible()
  // A day pressed is said above the chart.
  await analysis
    .getByRole('img', { name: /8時間00分（23:00〜7:00）・昼寝 1時間00分/ })
    .click()
  await expect(analysis.locator('figcaption')).toContainText(
    '8時間00分（23:00〜7:00）・昼寝 1時間00分',
  )
  // Over 30 days, the same night counts on 1 day of 30.
  await analysis
    .getByRole('radiogroup', { name: '期間' })
    .getByText('30日', { exact: true })
    .click()
  await expect(analysis).toContainText('記録した日1/30日')
  // The same days as a table, the newest first.
  await analysis
    .getByRole('radiogroup', { name: '表示' })
    .getByText('表', { exact: true })
    .click()
  const table = analysis.getByRole('table', { name: '日ごとの睡眠' })
  await expect(
    table.getByRole('row').filter({ hasText: '8時間00分' }),
  ).toContainText('23:00')
  await expect(
    analysis.getByRole('img', { name: '日ごとの睡眠時間' }),
  ).toHaveCount(0)

  // Deleting the night reads the analysis again.
  await page
    .getByRole('list', { name: '睡眠の一覧' })
    .getByRole('listitem')
    .last()
    .getByRole('button', { name: '削除' })
    .click()
  await page
    .getByRole('dialog', { name: /の睡眠を削除しますか？$/ })
    .getByRole('button', { name: '削除する' })
    .click()
  await expect(analysis).toContainText('記録した日0/30日')
})
