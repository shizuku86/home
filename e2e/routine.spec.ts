import { expect, test } from './support/fixtures'

// The morning routine, against the real API: its steps and mornings are
// encrypted with the owner's keys in the health records' space. YouTube is
// never reached: the player's address is answered here.

/** The date this morning began on: the sleep day starts at 05:00. */
function thisMorning(now = new Date()) {
  const start = new Date(now)
  if (start.getHours() < 5) start.setDate(start.getDate() - 1)
  return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
}

test('a morning is done step by step, おはよう and the weight from their records', async ({
  page,
  owner,
  sleep,
}) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>player</p>' }),
  )
  await page.goto('/old')
  await page
    .getByRole('navigation', { name: 'メインナビゲーション' })
    .getByRole('link', { name: '朝の習慣' })
    .click()
  await expect(page).toHaveURL(/\/old\/routine$/)
  await owner.unlock(page)
  await expect(
    page.getByRole('heading', { name: '朝の習慣', level: 1 }),
  ).toBeVisible()

  const steps = page.getByRole('list', { name: '今朝の手順' })
  const step = (name: string) => steps.getByRole('listitem', { name })
  await expect(steps.getByRole('listitem')).toHaveCount(8)
  const progress = page.getByTestId('routine-progress')
  await expect(progress).toHaveText('0 / 8 済み')

  // おはよう is recorded in the sleep records.
  await step('おはよう').getByRole('button', { name: 'おはよう' }).click()
  await expect(step('おはよう')).toContainText('に起きたと記録しています')
  await expect(progress).toHaveText('1 / 8 済み')
  expect((await sleep.list())[0]?.wokeAt).toBeTruthy()

  // The video plays only once asked, from YouTube's privacy-enhanced player.
  const radio = step('ラジオ体操第一')
  await expect(radio.locator('iframe')).toHaveCount(0)
  await radio.getByRole('button', { name: 'ラジオ体操第一を再生する' }).click()
  await expect(radio.locator('iframe')).toHaveAttribute(
    'src',
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/_YZZfaMGEOU\?/,
  )
  await radio.getByRole('checkbox', { name: '済んだ' }).check()
  await expect(progress).toHaveText('2 / 8 済み')

  // The weight is recorded in the weight records.
  // Always this morning's: there is no other day to choose.
  const weight = step('体重を測る')
  await expect(weight.getByLabel('日付')).toHaveCount(0)
  await weight.getByLabel('体重（kg）').fill('62.4')
  await weight.getByRole('button', { name: '記録する' }).click()
  await expect(weight).toContainText('今朝は 62.40 kg と記録しています。')
  await expect(progress).toHaveText('3 / 8 済み')
  expect(await sleep.weights.list()).toEqual([
    expect.objectContaining({ day: thisMorning(), kg: 62.4 }),
  ])

  // A check taken back is no longer done.
  const dress = step('着替える').getByRole('checkbox', { name: '済んだ' })
  await dress.check()
  await expect(progress).toHaveText('4 / 8 済み')
  await dress.uncheck()
  await expect(progress).toHaveText('3 / 8 済み')
  await expect(dress).not.toBeChecked()
  await dress.check()
  for (const name of ['ラジオ体操第二', '水を飲む', '顔を洗う', 'ひげをそる'])
    await step(name).getByRole('checkbox', { name: '済んだ' }).check()
  await expect(progress).toHaveText('8 / 8 済み')
  await expect(page.getByText('今朝の手順はすべて済みました。')).toBeVisible()
  const days = await sleep.routine.days()
  expect(Object.keys(days[0]?.done ?? {}).sort()).toEqual([
    'dress',
    'face',
    'radio-1',
    'radio-2',
    'shave',
    'water',
  ])

  // The latest mornings show what was done.
  const history = page.getByRole('region', { name: '最近の朝' })
  await expect(history.getByRole('row').nth(1)).toContainText('8 / 8')
})

test('the steps are changed, with what cannot be kept refused', async ({
  page,
  owner,
  sleep,
}) => {
  // The steps the defaults were before 水を飲む and the others joined.
  await sleep.routine.saveSteps([
    { id: 'wake', kind: 'wake', label: 'おはようを記録する' },
    {
      id: 'radio-1',
      kind: 'video',
      label: 'ラジオ体操第一',
      videoId: '_YZZfaMGEOU',
    },
    {
      id: 'radio-2',
      kind: 'video',
      label: 'ラジオ体操第二',
      videoId: 'yi1TbzML2cU',
    },
    { id: 'weight', kind: 'weight', label: '体重を測る' },
    { id: 'dress', kind: 'check', label: '着替える' },
  ])
  await page.goto('/old/routine')
  await owner.unlock(page)
  await page.getByRole('link', { name: '手順を変える' }).click()
  await expect(page).toHaveURL(/\/old\/settings\/routine$/)
  await expect(
    page.getByRole('heading', { name: '朝の習慣の手順', level: 1 }),
  ).toBeVisible()

  const row = (n: number) =>
    page.getByRole('listitem', { name: `${n}番目の手順` })
  // The second radio exercise goes; the weight moves up to second.
  await row(3).getByRole('button', { name: 'この手順を外す' }).click()
  await row(3).getByRole('button', { name: '上へ' }).click()
  await expect(row(2).getByLabel('名前')).toHaveValue('体重を測る')
  // One おはよう and one weight at most: only other kinds can be added.
  const add = page.getByRole('region', { name: '手順を足す' })
  await expect(add.getByRole('radio', { name: '体重' })).toHaveCount(0)
  await add.getByRole('radio', { name: '動画' }).check()
  await add.getByRole('button', { name: '足す' }).click()
  await row(5).getByLabel('名前').fill('ストレッチ')
  await row(5).getByLabel('YouTube の URL').fill('https://example.com/video')
  await page.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByRole('alert')).toContainText(
    '5番目の動画の URL が読めません。',
  )
  await row(5)
    .getByLabel('YouTube の URL')
    .fill('https://www.youtube.com/watch?v=yi1TbzML2cU')
  await page.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByText('手順を保存しました。')).toBeVisible()
  expect((await sleep.routine.steps()).map((s) => s.label)).toEqual([
    'おはようを記録する',
    '体重を測る',
    'ラジオ体操第一',
    '着替える',
    'ストレッチ',
  ])

  await page.getByRole('link', { name: '朝の習慣へ戻る' }).click()
  const steps = page.getByRole('list', { name: '今朝の手順' })
  await expect(steps.getByRole('listitem')).toHaveCount(5)
  await expect(steps.getByRole('listitem').nth(4)).toHaveAccessibleName(
    'ストレッチ',
  )
})
