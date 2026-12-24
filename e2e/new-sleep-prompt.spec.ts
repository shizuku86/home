import { expect, test } from './support/fixtures'
import type { Page } from '@playwright/test'

// Sleep comes first in the new UI too: until the day's sleep is recorded,
// and after おやすみ, the page is closed behind おはよう／おやすみ, against the
// real API.

test.use({ sleepPrompt: true })

const prompt = (page: Page) => page.getByRole('region', { name: '今日の睡眠' })

for (const width of [390, 1440]) {
  test(`every page asks first until the day is recorded at ${width}px`, async ({
    page,
    owner,
    sleep,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/library')
    await expect(prompt(page)).toBeVisible()
    await expect(prompt(page)).toContainText('まだ記録していません')
    const body = page.getByTestId('new-body')
    // Out of reach: nothing in it can be pressed.
    await expect(body).toHaveAttribute('inert', '')
    await expect(
      page
        .getByRole('link', { name: '設定', includeHidden: true })
        .first()
        .click({ timeout: 1_000 }),
    ).rejects.toThrow()
    await expect(page).toHaveURL(/\/library$/)

    await prompt(page).getByRole('button', { name: 'おはよう' }).click()
    await expect(prompt(page).getByRole('status')).toContainText(
      'に起きたと記録しました。',
    )
    await expect(body).not.toHaveAttribute('inert')
    expect(await sleep.list()).toEqual([
      expect.objectContaining({ sleptAt: null, wokeAt: expect.any(String) }),
    ])

    // A press by mistake is taken back, and the day is asked again.
    await prompt(page).getByRole('button', { name: '取り消す' }).click()
    await expect(prompt(page)).toContainText('まだ記録していません')
    expect(await sleep.list()).toEqual([])
    await expect(body).toHaveAttribute('inert', '')

    // 設定 stays open, so the prompt can be turned off.
    await page.goto('/settings/life')
    await expect(prompt(page)).toBeVisible()
    await expect(page.getByTestId('new-body')).not.toHaveAttribute('inert')
    // Once recorded, 閉じる puts the card away.
    await prompt(page).getByRole('button', { name: 'おはよう' }).click()
    await prompt(page).getByRole('button', { name: '閉じる' }).click()
    await expect(prompt(page)).toHaveCount(0)
  })
}

test('after おやすみ nothing else is used until おはよう', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.set({ bedtimeLock: true })
  const slept = new Date(Date.now() - 2 * 3_600_000).toISOString()
  await sleep.add({ sleptAt: slept, wokeAt: null })
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/')
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  // Only おはよう is offered.
  await expect(
    prompt(page).getByRole('button', { name: 'おやすみ' }),
  ).toHaveCount(0)
  await expect(page.getByTestId('new-body')).toHaveAttribute('inert', '')
  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(page.getByTestId('new-body')).not.toHaveAttribute('inert')
  expect(await sleep.list()).toEqual([
    expect.objectContaining({ sleptAt: slept, wokeAt: expect.any(String) }),
  ])
})
