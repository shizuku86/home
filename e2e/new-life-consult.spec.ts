import type { Page, Route } from '@playwright/test'

import { Food } from './support/food'
import { expect, test } from './support/fixtures'

// AI に相談 (docs/consult.md): the records are the owner's encrypted ones,
// opened on the page; the AI itself is stood in for here, by answering the
// API's one route.

interface Asked {
  service: string
  records: string
  messages: { role: string; text: string }[]
}

const day = (() => {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
})()

/** Answers `/api/v1/consult`; the questions asked. */
async function withAi(page: Page, answer?: (route: Route) => Promise<void>) {
  const asked: Asked[] = []
  await page.route(/\/api\/v1\/consult$/, async (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({
        json: {
          services: ['claude', 'openai'],
          left: 20 - asked.length,
          limit: 20,
        },
      })
    asked.push(route.request().postDataJSON() as Asked)
    if (answer) return answer(route)
    return route.fulfill({
      contentType: 'application/x-ndjson',
      body: [
        { type: 'text', text: `答え${asked.length}` },
        { type: 'end', how: 'done' },
      ]
        .map((event) => `${JSON.stringify(event)}\n`)
        .join(''),
    })
  })
  return asked
}

test('相談: agreed to first, only what is chosen is sent, and nothing stays', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.weights.record({ day, kg: 62.4 })
  const food = await Food.of(owner)
  await food.add('meals', { content: '納豆', amount: 100, recordedOn: day })
  const asked = await withAi(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/life')
  await page
    .getByTestId('new-right')
    .getByRole('link', { name: /AI に相談/ })
    .click()
  await expect(page).toHaveURL(/\/life\/consult$/)
  const main = page.getByRole('main')

  // Told what goes where, before anything can be asked.
  await expect(main.getByText(/暗号化を解いて送ります/)).toBeVisible()
  await expect(main.getByLabel('相談したいこと')).toHaveCount(0)
  await main.getByRole('button', { name: '同意して使い始める' }).click()

  // No record is chosen by itself; the meals are, by hand.
  await expect(main.getByText('記録は送りません。')).toBeVisible()
  for (const box of await main.getByRole('checkbox').all())
    await expect(box).not.toBeChecked()
  await main.getByRole('checkbox', { name: '食事' }).check()
  await main.getByRole('button', { name: '送る記録を見る' }).click()
  const preview = page.getByRole('dialog', { name: 'AI に送る記録' })
  await expect(preview.getByText(/納豆 \/ 100円/)).toBeVisible()
  const shown = await preview.locator('pre').textContent()
  await preview.getByRole('button', { name: '閉じる' }).click()

  await main.getByRole('radio', { name: 'ChatGPT' }).check({ force: true })
  await main.getByLabel('相談したいこと').fill('足りないものは？')
  await main.getByRole('button', { name: '送る', exact: true }).click()
  await expect(main.getByText('答え1')).toBeVisible()
  await expect(main.getByText('今日はあと 19 回相談できます。')).toBeVisible()
  // Exactly what was shown; the weight was not chosen.
  expect(asked[0]).toEqual({
    service: 'openai',
    records: shown,
    messages: [{ role: 'user', text: '足りないものは？' }],
  })
  expect(shown).not.toContain('62.40')

  // The next question carries the conversation, with the same records.
  await expect(main.getByRole('checkbox', { name: '体重' })).toBeDisabled()
  await main.getByLabel('相談したいこと').fill('ほかには？')
  await main.getByRole('button', { name: '送る', exact: true }).click()
  await expect(main.getByText('答え2')).toBeVisible()
  expect(asked[1].records).toBe(shown)
  expect(asked[1].messages.map(({ text }) => text)).toEqual([
    '足りないものは？',
    '答え1',
    'ほかには？',
  ])

  await main.getByRole('button', { name: '新しい相談を始める' }).click()
  await expect(main.getByText('答え1')).toHaveCount(0)
  await expect(main.getByRole('checkbox', { name: '体重' })).toBeEnabled()

  // Agreed once on this device; taken back, it is asked again.
  await page.reload()
  await main.getByRole('button', { name: '同意を取り消す' }).click()
  await expect(
    main.getByRole('button', { name: '同意して使い始める' }),
  ).toBeVisible()
})

test('相談: a question without an answer goes back in the box', async ({
  page,
  owner,
}) => {
  await withAi(page, (route) =>
    route.fulfill({ status: 502, json: { error: 'x' } }),
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/life/consult')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: '同意して使い始める' }).click()
  const box = main.getByLabel('相談したいこと')
  await box.fill('眠れません')
  await main.getByRole('button', { name: '送る', exact: true }).click()
  await expect(main.getByRole('alert')).toHaveText(/AI につながりませんでした/)
  await expect(box).toHaveValue('眠れません')
})

test('相談: 止める ends the answer', async ({ page, owner }) => {
  // Never answered.
  await withAi(page, () => new Promise(() => undefined))
  await owner.enter(page, '/life/consult')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: '同意して使い始める' }).click()
  await main.getByLabel('相談したいこと').fill('眠れません')
  await main.getByRole('button', { name: '送る', exact: true }).click()
  await expect(main.getByText('考えています…')).toBeVisible()
  await main.getByRole('button', { name: '止める' }).click()
  await expect(main.getByText('途中で止めました。')).toBeVisible()
  await expect(main.getByLabel('相談したいこと')).toHaveValue('眠れません')
})

test('相談: not offered until an AI is set up', async ({ page, owner }) => {
  // The real API, without the services' keys.
  await owner.enter(page, '/life')
  await expect(page.getByRole('list', { name: '今日の生活' })).toBeVisible()
  await expect(page.getByRole('link', { name: /AI に相談/ })).toHaveCount(0)
  await page.goto('/life/consult')
  await expect(
    page.getByText('AI への相談は、まだ準備ができていません。'),
  ).toBeVisible()
})
