import { expect, test } from './support/fixtures'
import type { Page } from '@playwright/test'

// 時計 and アラーム in the new UI's ユーティリティ: the same alarms as the
// old clock page's, kept in the vault with the user's keys.

interface KeptClock {
  clock?: {
    alarms: { time: string; on: boolean; name: string; days: number[] }[]
    wakeAlarm: { on: boolean; minutesBefore: number }
  }
}

const right = (page: Page) => page.getByTestId('new-right')

test('the clock shows the time to the second', async ({ page, owner }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 6, 59, 0) })
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/utilities/clock')
  await page.clock.pauseAt(new Date(2026, 11, 14, 6, 59, 30))
  await expect(right(page).getByTestId('clock-time')).toHaveText('06:59:30')
  await expect(right(page)).toContainText('2026年12月14日月曜日')
  await page.clock.runFor(2100)
  await expect(right(page).getByTestId('clock-time')).toHaveText('06:59:32')
})

for (const width of [390, 1440]) {
  test(`an alarm is added, rings at its time, and is changed and deleted at ${width}px`, async ({
    page,
    owner,
  }) => {
    // Monday 2026-12-14, half a minute before seven.
    await page.clock.install({ time: new Date(2026, 11, 14, 6, 59, 30) })
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/utilities/alarm')
    await page.getByRole('button', { name: 'アラームを追加' }).click()
    const edit = page.getByRole('dialog', { name: 'アラームを追加' })
    await edit.getByLabel('時刻').fill('07:00')
    await edit.getByLabel('名前（任意）').fill('朝')
    await edit.getByRole('button', { name: '保存' }).click()
    await expect(edit).toHaveCount(0)
    await expect(page.getByRole('status').first()).toContainText(
      '07:00のアラームを保存しました。',
    )
    const row = page.getByRole('listitem', { name: '07:00 朝' })
    await expect(row).toContainText('次は 12/14(月) 07:00')
    await expect
      .poll(
        async () => ((await owner.readVaultNow()) as KeptClock).clock?.alarms,
      )
      .toEqual([
        expect.objectContaining({ time: '07:00', name: '朝', on: true }),
      ])

    // It rings on any page, as on the old ones.
    await page.clock.fastForward('00:45')
    const alert = page.getByRole('dialog', { name: 'アラーム' })
    await expect(alert).toBeVisible()
    await alert.getByRole('button', { name: '止める' }).click()
    await expect(alert).toHaveCount(0)
    // Rung once, it is off, and stays in the list.
    await expect(
      row.getByRole('checkbox', { name: /鳴らす/ }),
    ).not.toBeChecked()

    // Changed to repeat on weekdays: turned on again.
    await row.getByRole('button', { name: '07:00 朝を変える' }).click()
    const change = page.getByRole('dialog', { name: 'アラームを変える' })
    for (const day of ['月', '火', '水', '木', '金'])
      await change
        .locator('label')
        .filter({ hasText: new RegExp(`^${day}$`) })
        .click()
    await change.getByRole('button', { name: '保存' }).click()
    await expect(change).toHaveCount(0)
    await expect(row).toContainText('月・火・水・木・金')
    await expect(row.getByRole('checkbox', { name: /鳴らす/ })).toBeChecked()
    await expect
      .poll(
        async () =>
          ((await owner.readVaultNow()) as KeptClock).clock?.alarms[0]?.days,
      )
      .toEqual([1, 2, 3, 4, 5])

    // Deleted only after asking.
    await row.getByRole('button', { name: '07:00 朝を削除' }).click()
    const ask = page.getByRole('dialog', { name: 'アラームを削除しますか？' })
    await ask.getByRole('button', { name: '削除する' }).click()
    await expect(ask).toHaveCount(0)
    await expect(row).toHaveCount(0)
    await expect(page.getByText('アラームはありません。')).toBeVisible()
  })
}

test('the wake alarm is turned on and changed', async ({ page, owner }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/utilities/alarm')
  const wake = page.getByRole('group', { name: '起床アラーム' })
  await wake.getByRole('checkbox', { name: /鳴らす/ }).click()
  // Checked once saved.
  await expect(wake.getByRole('checkbox', { name: /鳴らす/ })).toBeChecked()
  await expect
    .poll(
      async () => ((await owner.readVaultNow()) as KeptClock).clock?.wakeAlarm,
    )
    .toEqual(expect.objectContaining({ on: true }))
  await wake.getByRole('button', { name: '起床アラームを変える' }).click()
  const edit = page.getByRole('dialog', { name: '起床アラームを変える' })
  await edit
    .getByLabel('鳴らす時刻')
    .selectOption({ label: '起床時刻の10分前' })
  await edit.getByRole('button', { name: '保存' }).click()
  await expect(edit).toHaveCount(0)
  await expect(wake).toContainText('10分前')
  await expect
    .poll(
      async () => ((await owner.readVaultNow()) as KeptClock).clock?.wakeAlarm,
    )
    .toEqual(expect.objectContaining({ on: true, minutesBefore: 10 }))
})
