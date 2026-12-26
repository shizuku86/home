import { expect, test } from './support/fixtures'
import { calendarOf } from './support/calendar'

// カレンダー: a month and the day chosen, against the real API (encrypted
// with the owner's keys before they are sent). The page's clock is set to
// Saturday 26 December 2026.

const blank = { location: '', memo: '', until: null }

for (const width of [390, 1440]) {
  test(`events are shown on their days, added, changed and deleted at ${width}px`, async ({
    page,
    owner,
  }) => {
    const calendar = await calendarOf(owner)
    await calendar.add('00000000-0000-4000-8000-000000000001', {
      ...blank,
      title: '歯医者',
      allDay: false,
      start: '2026-12-26T10:00',
      end: '2026-12-26T11:00',
      location: '駅前',
      repeat: 'none',
    })
    await calendar.add('00000000-0000-4000-8000-000000000002', {
      ...blank,
      title: 'ジム',
      allDay: false,
      start: '2026-12-02T19:00',
      end: '2026-12-02T20:30',
      repeat: 'weekly',
    })
    await page.clock.install({ time: new Date('2026-12-26T09:00:00') })
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/calendar')

    await expect(
      page.getByRole('heading', { name: '2026年12月' }),
    ).toBeVisible()
    const day = page.getByRole('region', { name: '12月26日（土）' })
    const dentist = day.getByRole('button', { name: '歯医者を開く' })
    await expect(dentist).toContainText('10:00〜11:00')
    await expect(dentist).toContainText('駅前')
    // A weekly one is on each of its days.
    const month = page.getByRole('radiogroup', { name: '2026年12月の予定' })
    await expect(
      month.getByRole('radio', { name: '12月9日（水） 予定1件' }),
    ).toBeVisible()
    await month.getByRole('radio', { name: /^12月30日（水）/ }).click()
    const wednesday = page.getByRole('region', { name: '12月30日（水）' })
    await expect(
      wednesday.getByRole('button', { name: 'ジムを開く' }),
    ).toContainText('19:00〜20:30')

    // An all-day one, every year, added on the day chosen.
    await month.getByRole('radio', { name: /^12月31日（木）/ }).click()
    await page.getByRole('button', { name: '予定を追加' }).click()
    const form = page.getByRole('dialog', { name: '予定を追加' })
    await expect(form.getByLabel('開始日')).toHaveValue('2026-12-31')
    await form.getByLabel('タイトル').fill('大掃除')
    await form.getByLabel('終日').check()
    await form.getByText('毎年', { exact: true }).click()
    await expect(form.getByRole('radio', { name: '毎年' })).toBeChecked()
    await form.getByRole('button', { name: '保存する' }).click()
    await expect(form).toHaveCount(0)
    await expect(page.getByText('予定を保存しました。')).toBeVisible()
    await expect(
      page.getByRole('button', { name: '大掃除を開く' }),
    ).toContainText('終日')

    // Into the next month: the weekly one goes on.
    await page.getByRole('button', { name: '次の月' }).click()
    await expect(page.getByRole('heading', { name: '2027年1月' })).toBeVisible()
    await expect(
      page
        .getByRole('radiogroup', { name: '2027年1月の予定' })
        .getByRole('radio', { name: '1月6日（水） 予定1件' }),
    ).toBeVisible()

    // Changed: an end before the start is not kept.
    await page.getByRole('button', { name: '今日' }).click()
    await page.getByRole('button', { name: '歯医者を開く' }).click()
    const edit = page.getByRole('dialog', { name: '予定を変える' })
    await edit.getByLabel('タイトル').fill('眼科')
    await edit.getByLabel('終了時刻').fill('09:00')
    await expect(edit.getByRole('alert')).toHaveText('終了が開始より前です。')
    await expect(edit.getByRole('button', { name: '保存する' })).toBeDisabled()
    // The start moved: the end keeps the hour after it.
    await edit.getByLabel('終了時刻').fill('11:00')
    await edit.getByLabel('開始時刻').fill('13:00')
    await expect(edit.getByLabel('終了時刻')).toHaveValue('14:00')
    await edit.getByRole('button', { name: '保存する' }).click()
    await expect(edit).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: '眼科を開く' }),
    ).toContainText('13:00〜14:00')

    // Deleted, asked first.
    await page.getByRole('button', { name: '眼科を開く' }).click()
    await page
      .getByRole('dialog', { name: '予定を変える' })
      .getByRole('button', { name: '削除する' })
      .click()
    const ask = page.getByRole('dialog', { name: '「眼科」を削除しますか？' })
    await ask.getByRole('button', { name: '削除する' }).click()
    await expect(ask).toHaveCount(0)
    await expect(page.getByRole('button', { name: '眼科を開く' })).toHaveCount(
      0,
    )
    await expect(page.getByText('予定はありません。')).toBeVisible()

    const kept = await calendar.list()
    // In order of start (the page's clock is not the test's).
    const byStart = kept.sort((a, b) => a.start.localeCompare(b.start))
    expect(byStart.map((e) => [e.title, e.allDay, e.start, e.repeat])).toEqual([
      ['ジム', false, '2026-12-02T19:00', 'weekly'],
      ['大掃除', true, '2026-12-31', 'yearly'],
    ])
  })
}

test('the calendar is in the menu, and in the bar across a phone', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await owner.enter(page, '/')
  const bar = page
    .getByRole('navigation', { name: 'メニュー' })
    .locator('visible=true')
  // 名言集 makes room for it there; it stays in the menu slid in.
  await expect(bar.getByRole('link', { name: '名言集' })).toHaveCount(0)
  await bar.getByRole('link', { name: 'カレンダー' }).click()
  await expect(page).toHaveURL(/\/calendar$/)
  await expect(
    page.getByRole('heading', { name: 'カレンダー' }).first(),
  ).toBeVisible()
})
