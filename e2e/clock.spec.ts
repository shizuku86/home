import { FakeApp } from './support/fake-app'
import { expect, test } from './support/fixtures'

// The clock page: the time to the second and the stopwatch, kept in the
// tab; the alarms and timers, kept in the vault with the user's keys, so
// every device has the same.

interface KeptClock {
  clock?: {
    alarms: { time: string; on: boolean; name: string }[]
    timers: { id: string; name: string }[]
  }
}

test('the clock shows the time to the second, and the stopwatch counts', async ({
  page,
  owner,
}) => {
  // The time and the stopwatch read nothing of the account: no keys asked.
  owner.signInBrowser()
  await page.goto('/old/clock')
  const navigation = page.getByRole('navigation', {
    name: 'メインナビゲーション',
  })
  await expect(navigation.getByRole('link', { name: '時計' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByTestId('clock-time')).toHaveText(/^\d\d:\d\d:\d\d$/)
  const first = await page.getByTestId('clock-time').textContent()
  await expect(page.getByTestId('clock-time')).not.toHaveText(first ?? '')

  await page.getByRole('radio', { name: 'ストップウォッチ' }).check()
  await expect(page).toHaveURL(/tab=stopwatch/)
  const time = page.getByTestId('stopwatch-time')
  await expect(time).toHaveText('00:00.00')
  // Only what does something can be pressed.
  await expect(page.getByRole('button', { name: '一時停止' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'リセット' })).toBeDisabled()
  await page.getByRole('button', { name: '開始' }).click()
  await expect(page.getByRole('button', { name: '開始' })).toBeDisabled()
  await expect(time).not.toHaveText('00:00.00')
  await page.getByRole('button', { name: 'ラップ' }).click()
  await page.getByRole('button', { name: 'ラップ' }).click()
  await expect(page.getByText('ラップ 2')).toBeVisible()

  // It keeps counting on another page.
  await navigation.getByRole('link', { name: 'ホーム' }).click()
  await navigation.getByRole('link', { name: '時計' }).click()
  await page.getByRole('radio', { name: 'ストップウォッチ' }).check()
  await expect(page.getByText('ラップ 2')).toBeVisible()
  await page.getByRole('button', { name: '一時停止' }).click()
  const paused = await time.textContent()
  await page.waitForTimeout(300)
  await expect(time).toHaveText(paused ?? '')
  await page.getByRole('button', { name: 'リセット' }).click()
  await expect(time).toHaveText('00:00.00')
  await expect(page.getByText('ラップ 1')).toHaveCount(0)
})

test('a timer is kept for every device and rings on any page', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/old/clock?tab=timer')
  await page.getByLabel('秒').fill('2')
  await page.getByLabel('名前（任意）').fill('お茶')
  await page.getByRole('button', { name: '開始' }).click()
  const going = page.getByRole('listitem', { name: 'お茶' })
  await expect(going).toBeVisible()
  await expect(going.getByRole('button', { name: '再開' })).toBeDisabled()
  // Kept with the keys: the server's copy has it.
  const kept = async () =>
    ((await owner.readVaultNow()) as KeptClock).clock?.timers.map((t) => t.name)
  expect(await kept()).toEqual(['お茶'])

  // A usual length starts with one press; paused, it does not ring.
  await page.getByRole('button', { name: '3分', exact: true }).click()
  const three = page.getByRole('listitem', { name: '3分' })
  await three.getByRole('button', { name: '一時停止' }).click()
  await expect(three.getByRole('button', { name: '再開' })).toBeEnabled()

  await page
    .getByRole('navigation', { name: 'メインナビゲーション' })
    .getByRole('link', { name: 'ホーム' })
    .click()
  const alert = page.getByRole('dialog', { name: 'タイマー' })
  await expect(alert).toBeVisible({ timeout: 8000 })
  await expect(alert).toContainText('お茶')
  // Only its own buttons end it: no 閉じる, Esc, or a click outside.
  await expect(alert.getByRole('button', { name: '閉じる' })).toHaveCount(0)
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await page.mouse.click(5, 5)
  await expect(alert).toBeVisible()
  await alert.getByRole('button', { name: '止める' }).click()
  await expect(alert).toBeHidden()
  // Stopped here, it is gone for every device.
  await expect.poll(kept).toEqual(['3分'])
})

test('a timer stopped on another device does not ring here', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/old/clock?tab=timer')
  await page.getByLabel('秒').fill('3')
  await page.getByLabel('名前（任意）').fill('洗濯')
  await page.getByRole('button', { name: '開始' }).click()
  await expect(page.getByRole('listitem', { name: '洗濯' })).toBeVisible()
  await owner.changeVault((vault) => {
    const clock = (vault as KeptClock).clock
    return clock ? { ...vault, clock: { ...clock, timers: [] } } : undefined
  })
  // Checked against the newest vault before it rings.
  await page.waitForTimeout(5000)
  await expect(page.getByRole('dialog', { name: 'タイマー' })).toHaveCount(0)
  await expect(page.getByRole('listitem', { name: '洗濯' })).toHaveCount(0)
})

test('an alarm rings at its time, snoozes, and a one-time one turns off', async ({
  page,
  owner,
}) => {
  // Monday 2026-12-14, half a minute before seven, on this device's clock.
  await page.clock.install({ time: new Date(2026, 11, 14, 6, 59, 30) })
  await owner.enter(page, '/old/clock?tab=alarm')
  await page.getByRole('button', { name: 'アラームを追加' }).click()
  const edit = page.getByRole('dialog', { name: 'アラームを追加' })
  await edit.getByLabel('時刻').fill('07:00')
  await edit.getByLabel('名前（任意）').fill('朝')
  await edit.getByRole('button', { name: '保存' }).click()
  await expect(edit).toBeHidden()
  const row = page.getByRole('listitem', { name: '07:00 朝' })
  await expect(row).toContainText('次は 12/14(月) 07:00')
  await expect
    .poll(async () => ((await owner.readVaultNow()) as KeptClock).clock?.alarms)
    .toEqual([expect.objectContaining({ time: '07:00', name: '朝', on: true })])

  await page.clock.fastForward('00:45')
  const alert = page.getByRole('dialog', { name: 'アラーム' })
  await expect(alert).toBeVisible()
  await expect(alert).toContainText('朝')
  await alert.getByRole('button', { name: 'スヌーズ（5分）' }).click()
  await expect(alert).toBeHidden()
  await page.clock.fastForward('05:05')
  await expect(alert).toBeVisible()
  await alert.getByRole('button', { name: '止める' }).click()
  await expect(alert).toBeHidden()
  // Rung once, it is off, and stays in the list.
  await expect(row.getByRole('checkbox', { name: /鳴らす/ })).not.toBeChecked()
})

test('in the Windows app, the app rings: the page hands it the clock and saves what was done there', async ({
  page,
  owner,
}) => {
  const app = await FakeApp.install(page)
  const handed = async () =>
    (await app.last('clock_changed'))?.snapshot as
      { timers: { id: string; name: string }[] } | undefined

  await owner.enter(page, '/old/clock?tab=timer')
  await page.getByLabel('秒').fill('1')
  await page.getByLabel('名前（任意）').fill('お茶')
  await page.getByRole('button', { name: '開始' }).click()
  await expect
    .poll(async () => (await handed())?.timers.map((t) => t.name))
    .toEqual(['お茶'])
  // The page does not ring itself, nor ask to sound.
  await page.waitForTimeout(2500)
  await expect(page.getByRole('dialog', { name: 'タイマー' })).toHaveCount(0)
  await expect(page.getByText('音を鳴らせるようにする')).toBeHidden()

  // 止める in the app's window: saved in the vault, for every device.
  const id = (await handed())?.timers[0].id ?? ''
  await app.setActions([{ id: '1', kind: 'stopTimer', timer: id }])
  await expect
    .poll(
      async () => ((await owner.readVaultNow()) as KeptClock).clock?.timers,
      { timeout: 10_000 },
    )
    .toEqual([])
  await expect
    .poll(async () =>
      (await app.calls()).some(
        (call) =>
          call.command === 'clock_actions_done' &&
          (call.args.ids as string[] | undefined)?.join() === '1',
      ),
    )
    .toBe(true)
  await expect(page.getByRole('listitem', { name: 'お茶' })).toHaveCount(0)
})

test('the wake alarm is kept in the vault and handed to the Windows app', async ({
  page,
  owner,
}) => {
  const app = await FakeApp.install(page)
  await owner.enter(page, '/old/clock?tab=alarm')
  const wake = page.getByRole('group', { name: '起床アラーム' })
  await expect(wake).toContainText('夜の制限の起床時刻に鳴ります')
  await expect(wake.getByRole('checkbox', { name: /鳴らす/ })).not.toBeChecked()

  await wake.getByRole('button', { name: '起床アラームを変える' }).click()
  const edit = page.getByRole('dialog', { name: '起床アラームを変える' })
  await edit
    .getByLabel('鳴らす時刻')
    .selectOption({ label: '起床時刻の10分前' })
  await edit.getByLabel('音').selectOption({ label: 'やわらかい音' })
  await edit.getByRole('button', { name: '保存' }).click()
  await expect(edit).toBeHidden()
  await expect(wake).toContainText('夜の制限の起床時刻の10分前に鳴ります')
  await expect(wake.getByRole('checkbox', { name: /鳴らす/ })).toBeChecked()
  const kept = async () =>
    ((await owner.readVaultNow()) as { clock?: { wakeAlarm?: unknown } }).clock
      ?.wakeAlarm
  await expect
    .poll(kept)
    .toEqual(
      expect.objectContaining({ on: true, minutesBefore: 10, sound: 'soft' }),
    )
  await expect
    .poll(
      async () =>
        (
          (await app.last('clock_changed'))?.snapshot as
            { wakeAlarm?: unknown } | undefined
        )?.wakeAlarm,
    )
    .toEqual(expect.objectContaining({ on: true, minutesBefore: 10 }))

  // The box follows the vault once it is saved.
  await wake.getByRole('checkbox', { name: /鳴らす/ }).click()
  await expect(wake.getByRole('checkbox', { name: /鳴らす/ })).not.toBeChecked()
  await expect.poll(kept).toEqual(expect.objectContaining({ on: false }))
})
