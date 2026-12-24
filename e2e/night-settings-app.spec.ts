import { FakeApp } from './support/fake-app'
import { expect, test } from './support/fixtures'

// The night settings are saved with the sleep records and, in the Windows
// app's window, handed to the app, which says when they take effect: a
// change that eases the restriction waits a day (docs/windows-app-design.md
// 9). The app is played in the page; its rules are tested in Rust.

test('the night settings are saved and handed to the Windows app', async ({
  page,
  owner,
}) => {
  const app = await FakeApp.install(page)
  await owner.enter(page, '/old/settings/sleep')
  const form = page.getByRole('region', { name: 'PCの夜の制限' })
  const monday = form.getByRole('checkbox', { name: '月曜日' })
  await expect(monday).not.toBeChecked()

  // What the app would refuse is not saved.
  await monday.check()
  await form.getByLabel('緊急解除の待ち時間（分）').fill('0')
  await form.getByRole('button', { name: '保存する' }).click()
  await expect(form.getByRole('alert')).toHaveText(
    '緊急解除の待ち時間は 1〜60 分にしてください。',
  )
  expect(await app.last('night_settings_changed')).toBeUndefined()

  await form.getByLabel('緊急解除の待ち時間（分）').fill('10')
  await form.getByRole('button', { name: '保存する' }).click()
  await expect(form.getByRole('status').first()).toHaveText('保存しました。')
  await expect(form.getByTestId('night-on-this-pc')).toHaveText(
    'このPCでは、いまの設定が効いています。',
  )
  const handed = (await app.last('night_settings_changed'))?.settings as {
    days: unknown[]
    waitMinutes: number
  }
  expect(handed.days[0]).toEqual({ bed: '23:00', wake: '07:00' })
  expect(handed.days.slice(1)).toEqual(Array(6).fill(null))
  expect(handed.waitMinutes).toBe(10)

  // Read back on a new page; the app says an easing change waits.
  await app.keepAnswer('night_settings_changed', '2026-12-14T22:05:00')
  await page.reload()
  await expect(monday).toBeChecked()
  await expect(form.getByTestId('night-on-this-pc')).toHaveText(
    'このPCでは、制限を緩める変更が 12月14日 22:05 から効きます。それまでは前の設定のままです。',
  )
})
