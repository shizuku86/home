import { expect, test } from './support/fixtures'
import type { Page } from '@playwright/test'

// おはよう／おやすみ and the prompt that opens every page until the day's
// sleep is recorded, against the real API: the records and the settings
// are read back from the owner's encrypted sleep records.

test.use({ sleepPrompt: true })

const prompt = (page: Page) => page.getByRole('region', { name: '今日の睡眠' })

test('every page asks first until the day is recorded', async ({
  page,
  owner,
  sleep,
}) => {
  await owner.enter(page, '/old/library')
  await expect(prompt(page)).toBeVisible()
  const body = page.getByTestId('app-body')
  await expect(body).toHaveCSS('opacity', '0.4')
  // Faded and out of reach: nothing in it can be pressed.
  await expect(body).toHaveAttribute('inert', '')
  await expect(
    page
      .getByRole('link', { name: '蔵書', exact: true, includeHidden: true })
      .click({ timeout: 1_000 }),
  ).rejects.toThrow()
  await expect(page).toHaveURL(/\/old\/library$/)

  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(prompt(page).getByRole('status')).toContainText(
    'に起きたと記録しました。',
  )
  await expect(body).toHaveCSS('opacity', '1')
  await expect(body).not.toHaveAttribute('inert')
  expect(await sleep.list()).toEqual([
    expect.objectContaining({ sleptAt: null, wokeAt: expect.any(String) }),
  ])

  // A press by mistake is taken back, and the day is asked again.
  await prompt(page).getByRole('button', { name: '取り消す' }).click()
  await expect(prompt(page)).toContainText('まだ記録していません')
  expect(await sleep.list()).toEqual([])

  await expect(body).toHaveAttribute('inert', '')

  // The settings stay open, so the prompt can be turned off.
  await page.getByRole('button', { name: 'アカウント' }).click()
  await page
    .getByRole('navigation', { name: 'アカウントメニュー' })
    .getByRole('link', { name: '設定' })
    .click()
  await expect(page).toHaveURL(/\/old\/settings$/)
  await expect(prompt(page)).toBeVisible()
  await expect(body).not.toHaveAttribute('inert')
})

test('after おやすみ nothing else is used until おはよう', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.set({ bedtimeLock: true })
  await owner.enter(page, '/old/library')
  await prompt(page).getByRole('button', { name: 'おやすみ' }).click()
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  const body = page.getByTestId('app-body')
  await expect(body).toHaveAttribute('inert', '')
  await expect(
    prompt(page).getByRole('button', { name: 'おやすみ' }),
  ).toHaveCount(0)
  // Still closed on opening the app again, the sleep page too.
  await page.goto('/old/health/sleep')
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  await expect(body).toHaveAttribute('inert', '')
  await page.reload()
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  await expect(body).toHaveAttribute('inert', '')
  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(body).not.toHaveAttribute('inert')
  // One night, begun and completed.
  expect(await sleep.list()).toEqual([
    expect.objectContaining({
      sleptAt: expect.any(String),
      wokeAt: expect.any(String),
    }),
  ])
})

test('おはよう completes the night that おやすみ began', async ({
  page,
  owner,
  sleep,
}) => {
  // 07:00, after a night from midnight: the day (from 05:00) has nothing.
  const morning = new Date()
  morning.setHours(7, 0, 0, 0)
  await page.clock.setFixedTime(morning)
  const slept = new Date(morning.getTime() - 7 * 3_600_000).toISOString()
  // The night began before the day did, so the day is still unrecorded.
  await sleep.add({ sleptAt: slept, wokeAt: null })
  await owner.enter(page, '/old/health/sleep')
  // The sleep page is closed like any other until the day is recorded.
  await expect(page.getByTestId('app-body')).toHaveAttribute('inert', '')
  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(prompt(page).getByRole('status')).toContainText('起きた')
  await expect(page.getByTestId('app-body')).not.toHaveAttribute('inert')
  expect(await sleep.list()).toEqual([
    expect.objectContaining({ sleptAt: slept, wokeAt: morning.toISOString() }),
  ])
  await prompt(page).getByRole('button', { name: '取り消す' }).click()
  await expect(
    prompt(page).getByRole('button', { name: '取り消す' }),
  ).toHaveCount(0)
  // Taken back: the night is open again, not deleted.
  expect(await sleep.list()).toEqual([
    expect.objectContaining({ sleptAt: slept, wokeAt: null }),
  ])
})

test('nothing is asked once recorded, or when turned off', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.add({ sleptAt: null, wokeAt: new Date().toISOString() })
  await owner.enter(page, '/old/library')
  await expect(page.getByTestId('app-body')).toBeVisible()
  await expect(prompt(page)).toHaveCount(0)
})

test('the day boundary and the prompt are set in the settings', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/old/settings/sleep')
  await expect(prompt(page)).toBeVisible()
  await page.getByLabel('一日の区切り').selectOption('4')
  await expect(page.getByText('保存しました。')).toBeVisible()
  await page.getByLabel('記録するまで、ほかの機能を使えなくする').uncheck()
  await expect(page.getByText('保存しました。')).toBeVisible()
  await page.getByLabel('おやすみのあとは、おはようまで使えなくする').check()
  // Saved before the page is read again: a reload meanwhile drops the save.
  await expect(page.getByText('保存しました。')).toBeVisible()
  await expect(prompt(page)).toHaveCount(0)
  await expect(page.getByTestId('app-body')).toHaveCSS('opacity', '1')
  // Kept: read again on the next visit.
  await page.reload()
  await expect(page.getByLabel('一日の区切り')).toHaveValue('4')
  await expect(
    page.getByLabel('記録するまで、ほかの機能を使えなくする'),
  ).not.toBeChecked()
  await expect(
    page.getByLabel('おやすみのあとは、おはようまで使えなくする'),
  ).toBeChecked()
  await expect(prompt(page)).toHaveCount(0)
})

test.describe('with the prompt off', () => {
  test.use({ sleepPrompt: false })

  test('an edit is not saved over a change made since', async ({
    page,
    owner,
    sleep,
  }) => {
    const at = new Date(Date.now() - 2 * 86_400_000).toISOString()
    const { id } = await sleep.add({ sleptAt: at, wokeAt: null })
    await owner.enter(page, '/old/health/sleep')
    await page.getByRole('button', { name: /睡眠記録を編集/ }).click()
    // Another tab changes it while the form is open.
    const later = new Date(Date.parse(at) + 8 * 3_600_000).toISOString()
    await sleep.edit(id, { sleptAt: at, wokeAt: later })
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText(
      '別の画面で記録が変わりました。一覧を更新してください。',
    )
    expect(await sleep.list()).toEqual([
      expect.objectContaining({ sleptAt: at, wokeAt: later }),
    ])
  })

  test('a waking time recorded alone joins the night before', async ({
    page,
    owner,
    sleep,
  }) => {
    const slept = new Date(Date.now() - 30 * 3_600_000).toISOString()
    const woke = new Date(Date.now() - 22 * 3_600_000).toISOString()
    await sleep.add({ sleptAt: slept, wokeAt: null })
    await sleep.add({ sleptAt: null, wokeAt: woke })
    await owner.enter(page, '/old/health/sleep')
    await expect(page.locator('article')).toHaveCount(2)
    // Only the waking time is offered to join the night before it.
    await expect(
      page.getByRole('button', { name: '前の就寝とまとめる' }),
    ).toHaveCount(1)
    await page.getByRole('button', { name: '前の就寝とまとめる' }).click()
    await expect(page.getByText('ひとつの記録にまとめました。')).toBeVisible()
    await expect(page.locator('article')).toHaveCount(1)
    expect(await sleep.list()).toEqual([
      expect.objectContaining({ sleptAt: slept, wokeAt: woke }),
    ])
  })
})

test('a night left open for days still keeps the app closed', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.set({ bedtimeLock: true })
  const slept = new Date(Date.now() - 50 * 3_600_000).toISOString()
  await sleep.add({ sleptAt: slept, wokeAt: null })
  await owner.enter(page, '/old/library')
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(page.getByTestId('app-body')).not.toHaveAttribute('inert')
  // Too long for one night: recorded on its own.
  expect(await sleep.list()).toEqual([
    expect.objectContaining({ sleptAt: null, wokeAt: expect.any(String) }),
    expect.objectContaining({ sleptAt: slept, wokeAt: null }),
  ])
})
