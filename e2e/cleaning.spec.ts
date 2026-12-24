import { expect, test } from './support/fixtures'

// The cleaning, against the real API: its chores and days are encrypted
// with the owner's keys in the health records' space.

const localDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

test('chores are checked day by day, today and a day before', async ({
  page,
  owner,
  sleep,
}) => {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  await page.goto('/old')
  await page
    .getByRole('navigation', { name: 'メインナビゲーション' })
    .getByRole('link', { name: '掃除' })
    .click()
  await expect(page).toHaveURL(/\/old\/cleaning$/)
  await owner.unlock(page)
  await expect(
    page.getByRole('heading', { name: '掃除', level: 1 }),
  ).toBeVisible()

  const chores = page.getByRole('list', { name: 'この日の掃除' })
  await expect(chores.getByRole('checkbox')).toHaveCount(12)
  await expect(page.getByLabel('日付')).toHaveValue(localDay(today))
  await chores.getByRole('checkbox', { name: '掃除機をかける' }).check()
  await expect(page.getByTestId('cleaning-progress')).toHaveText('1 / 12 済み')
  await chores.getByRole('checkbox', { name: '洗濯物を干す' }).check()
  await expect(page.getByTestId('cleaning-progress')).toHaveText('2 / 12 済み')

  // A day before: its own checks.
  await page.getByLabel('日付').fill(localDay(yesterday))
  await expect(page.getByTestId('cleaning-progress')).toHaveText('0 / 12 済み')
  await chores.getByRole('checkbox', { name: 'トイレを掃除する' }).check()
  await expect(page.getByTestId('cleaning-progress')).toHaveText('1 / 12 済み')

  // Taken back on today.
  await page.getByLabel('日付').fill(localDay(today))
  await chores.getByRole('checkbox', { name: '洗濯物を干す' }).uncheck()
  await expect(page.getByTestId('cleaning-progress')).toHaveText('1 / 12 済み')

  const history = page.getByRole('region', { name: '最近の掃除' })
  await expect(history.getByRole('row')).toHaveCount(15)
  await expect(history.getByRole('row').nth(1)).toContainText('1 / 12')
  await expect(history.getByRole('row').nth(2)).toContainText('1 / 12')

  const days = await sleep.cleaning.days()
  expect(
    Object.fromEntries(days.map((d) => [d.day, Object.keys(d.done)])),
  ).toEqual({
    [localDay(today)]: ['vacuum'],
    [localDay(yesterday)]: ['toilet'],
  })
})

test('the chores are changed, with an empty name refused', async ({
  page,
  owner,
  sleep,
}) => {
  await page.goto('/old/cleaning')
  await owner.unlock(page)
  await page.getByRole('link', { name: '項目を変える' }).click()
  await expect(page).toHaveURL(/\/old\/settings\/cleaning$/)
  await expect(
    page.getByRole('heading', { name: '掃除の項目', level: 1 }),
  ).toBeVisible()

  const row = (n: number) =>
    page.getByRole('listitem', { name: `${n}番目の項目`, exact: true })
  // 換気 goes; the kitchen moves up.
  await row(2).getByRole('button', { name: 'この項目を外す' }).click()
  await row(7).getByRole('button', { name: '上へ' }).click()
  await expect(row(6).getByLabel('名前')).toHaveValue('キッチンを掃除する')
  await page.getByRole('button', { name: '項目を足す' }).click()
  await page.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByRole('alert')).toContainText(
    '12番目の項目の名前を入力してください',
  )
  await row(12).getByLabel('名前').fill('換気扇を掃除する')
  await page.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByText('項目を保存しました。')).toBeVisible()
  expect((await sleep.cleaning.chores()).map((c) => c.label)).toEqual([
    '掃除機をかける',
    '洗濯機を回す',
    '洗濯物を干す',
    '洗濯物を畳む',
    'トイレを掃除する',
    'キッチンを掃除する',
    '風呂を掃除する',
    '洗面台を掃除する',
    '机を拭く',
    '布団を整える',
    'ゴミを出す',
    '換気扇を掃除する',
  ])

  await page.getByRole('link', { name: '掃除へ戻る' }).click()
  const chores = page.getByRole('list', { name: 'この日の掃除' })
  await expect(chores.getByRole('checkbox')).toHaveCount(12)
  await expect(chores.getByRole('checkbox').nth(11)).toHaveAccessibleName(
    /換気扇を掃除する/,
  )
})
