import { expect, test } from './support/fixtures'

// 設定 › 生活 in the new UI: the morning's steps, the chores, the sleep
// settings and the PCs' night restriction, kept encrypted with the health
// records, against the real API.

test('生活 is reached from the day, and its steps are changed', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.routine.saveSteps([
    { id: 'wake', kind: 'wake', label: 'おはようを記録する' },
    { id: 'weight', kind: 'weight', label: '体重を測る' },
    { id: 'dress', kind: 'check', label: '着替える' },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/life')
  await page.getByRole('link', { name: '手順を変える' }).click()
  await expect(page).toHaveURL(/\/settings\/life$/)

  const steps = page.getByRole('region', { name: '朝の手順' })
  const row = (n: number) =>
    steps.getByRole('listitem', { name: `${n}番目の手順` })
  // 着替える goes up; one おはよう and one weight at most.
  await row(3).getByRole('button', { name: '上へ' }).click()
  await expect(row(2).getByLabel('名前')).toHaveValue('着替える')
  const add = steps.getByRole('region', { name: '手順を足す' })
  await expect(add.getByText('体重', { exact: true })).toHaveCount(0)
  await add.getByText('動画', { exact: true }).click()
  await add.getByRole('button', { name: '足す' }).click()
  await row(4).getByLabel('名前').fill('ストレッチ')
  await row(4).getByLabel('YouTube の URL').fill('https://example.com/video')
  await steps.getByRole('button', { name: '保存する' }).click()
  await expect(steps.getByRole('alert')).toContainText(
    '4番目の動画の URL が読めません。',
  )
  await row(4)
    .getByLabel('YouTube の URL')
    .fill('https://www.youtube.com/watch?v=yi1TbzML2cU')
  await steps.getByRole('button', { name: '保存する' }).click()
  await expect(steps.getByText('手順を保存しました。')).toBeVisible()
  expect((await sleep.routine.steps()).map((s) => s.label)).toEqual([
    'おはようを記録する',
    '着替える',
    '体重を測る',
    'ストレッチ',
  ])
})

test('the chores are changed, with an empty name refused', async ({
  page,
  owner,
  sleep,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/settings/life')
  const chores = page.getByRole('region', { name: '掃除の項目' })
  const row = (n: number) =>
    chores.getByRole('listitem', { name: `${n}番目の項目`, exact: true })
  await row(2).getByRole('button', { name: 'この項目を外す' }).click()
  await chores.getByRole('button', { name: '項目を足す' }).click()
  await chores.getByRole('button', { name: '保存する' }).click()
  await expect(chores.getByRole('alert')).toContainText(
    '12番目の項目の名前を入力してください',
  )
  await row(12).getByLabel('12番目の項目の名前').fill('換気扇を掃除する')
  await chores.getByRole('button', { name: '保存する' }).click()
  await expect(chores.getByText('項目を保存しました。')).toBeVisible()
  const saved = (await sleep.cleaning.chores()).map((c) => c.label)
  expect(saved).toHaveLength(12)
  expect(saved.at(-1)).toBe('換気扇を掃除する')
  // Nothing on the page is wider than the phone.
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
})

test('the sleep settings are kept as soon as they change', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/settings/life')
  const sleepPart = page.getByRole('region', { name: '睡眠', exact: true })
  const dayStart = sleepPart.getByLabel('一日の区切り')
  await dayStart.selectOption('4')
  await expect(page.getByTestId('sleep-settings-said')).toHaveText(
    '保存しました。',
  )
  const lock = sleepPart.getByRole('checkbox', {
    name: /Windows アプリでも、おはようまで home を使えなくする/,
  })
  await lock.check()
  await expect(lock).toBeChecked()

  await page.reload()
  await expect(
    page
      .getByRole('region', { name: '睡眠', exact: true })
      .getByLabel('一日の区切り'),
  ).toHaveValue('4')
  await expect(
    page.getByRole('checkbox', {
      name: /Windows アプリでも、おはようまで home を使えなくする/,
    }),
  ).toBeChecked()
})

test('the night restriction refuses a short phrase and keeps a good one', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/settings/life')
  const night = page.getByRole('region', { name: 'PCの夜の制限' })
  await night.getByRole('checkbox', { name: '月曜日' }).check()
  await night.getByLabel('緊急解除の文').fill('短い')
  await night.getByRole('button', { name: '保存する' }).click()
  await expect(night.getByRole('alert').first()).not.toBeEmpty()
  await night
    .getByLabel('緊急解除の文')
    .fill('わたしは夜ふかしをやめて、明日のためにいまから眠ります。')
  await night.getByRole('button', { name: '保存する' }).click()
  await expect(night.getByRole('status').first()).not.toBeEmpty()

  await page.reload()
  await expect(
    page
      .getByRole('region', { name: 'PCの夜の制限' })
      .getByRole('checkbox', { name: '月曜日' }),
  ).toBeChecked()
})
