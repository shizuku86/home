import { createHash } from 'node:crypto'

import { expect, test } from './support/fixtures'
import { CookieJar } from './support/cookie-jar'
import { Food } from './support/food'
import type { Owner } from './support/owner'
import type { Page } from '@playwright/test'

// ChatGPT から記録: ChatGPT opens the page where the owner allows it, takes
// up its tokens, and puts a food and a meal in with them alone; both are
// in the records the next time a page reads them.

const mcpUrl = 'http://localhost:8787/api/v1/mcp'
const verifier = 'v'.repeat(43)
const client = {
  client_id: 'https://chatgpt.com/oauth/client.json',
  redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
}

const connectPath = `/connect/chatgpt?${new URLSearchParams({
  ...client,
  response_type: 'code',
  code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  code_challenge_method: 'S256',
  resource: mcpUrl,
  scope: 'food:write',
  state: 'oauth_s_1/2=',
}).toString()}`

/** Presses the answer on the page: where the browser goes back to. */
async function answer(page: Page, button: string) {
  await page.route('https://chatgpt.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: 'ChatGPT' }),
  )
  if (!page.url().includes('/connect/chatgpt')) await page.goto(connectPath)
  await page.getByRole('main').getByRole('button', { name: button }).click()
  await page.waitForURL('https://chatgpt.com/**')
  return new URL(page.url())
}

/** Takes up the code as ChatGPT does, without the owner's session. */
async function takeUp(owner: Owner, code: string) {
  const response = await owner.backend.fetch(
    '/api/v1/assistant/token',
    {
      method: 'POST',
      body: new URLSearchParams({
        ...client,
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
        resource: mcpUrl,
      }),
    },
    new CookieJar(),
  )
  return ((await response.json()) as { access_token: string }).access_token
}

const use = (owner: Owner, access: string, name: string, input: object) =>
  owner.backend.fetch(
    '/api/v1/mcp',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${access}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-11-25',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: input },
      }),
    },
    new CookieJar(),
  )

for (const width of [390, 1440]) {
  test(`a food and a meal told to ChatGPT are in the records at ${width}px`, async ({
    page,
    owner,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    // The keys opened once, as the records are read with them.
    await owner.enter(page, '/life')
    const back = await answer(page, '許可する')
    expect(back.origin + back.pathname).toBe(client.redirect_uri)
    expect(back.searchParams.get('state')).toBe('oauth_s_1/2=')
    const access = await takeUp(owner, back.searchParams.get('code')!)

    await use(owner, access, 'add_usual_food', {
      name: '納豆',
      quantity: 50,
      unit: 'g',
      price: 40,
      nutrients: { energy: 100 },
      nutrientSource: '商品のラベル',
    })
    await use(owner, access, 'record_meal', {
      foods: [
        {
          name: '納豆',
          quantity: 1,
          unit: 'g',
          quantityAssumed: true,
          nutrients: { energy: 1.84, calcium: 0.91 },
          nutrientSource: '日本食品標準成分表',
        },
        { name: 'ご飯', quantity: 150, unit: 'g' },
      ],
      dishes: [
        {
          name: '味噌汁',
          ingredients: [{ name: '豆腐', quantity: 40, unit: 'g' }],
        },
      ],
      mealKind: 'lunch',
    })

    await page.goto('/life/meals')
    const main = page.getByRole('main')
    await expect(
      main.getByText('ChatGPT から食事を 1 件記録しました。'),
    ).toBeVisible()
    const meal = main.getByRole('listitem').filter({ hasText: '納豆50g' })
    await expect(meal).toHaveCount(1)
    await expect(meal).toContainText('ご飯150g')
    await expect(meal).toContainText('味噌汁')
    await expect(meal).toContainText('昼食')
    await expect(meal).toContainText('40円')
    // Moved once: read again, it is there and said no more.
    await page.reload()
    await expect(meal).toHaveCount(1)
    await expect(main.getByText(/^ChatGPT から食事を/)).toHaveCount(0)
    const food = await Food.of(owner)
    expect(await food.foods.list()).toEqual([
      expect.objectContaining({ name: '納豆', price: 40 }),
    ])
    expect(await food.list('meals')).toEqual([
      expect.objectContaining({
        amount: 40,
        mealKind: 'lunch',
        items: [
          expect.objectContaining({
            name: '納豆',
            // What was registered first, then what was searched, for 50 g.
            nutrients: { energy: 100, calcium: 45.5 },
            nutrientSource: '商品のラベル、日本食品標準成分表',
          }),
          expect.objectContaining({ name: 'ご飯', itemId: null }),
          expect.objectContaining({ name: '豆腐', dish: '味噌汁' }),
        ],
      }),
    ])

    // Ended in the settings, ChatGPT puts in nothing more.
    await page.goto('/settings/assistant')
    // Beside the list on a wide screen, in the middle on a phone.
    const settings = width > 1000 ? page.getByTestId('new-right') : main
    await expect(settings.getByText(/^つないでいます/)).toBeVisible()
    await expect(settings.getByLabel('サーバーの URL')).toHaveValue(mcpUrl)
    await settings.getByRole('button', { name: '接続を切る' }).click()
    const asked = page.getByRole('dialog', {
      name: 'ChatGPT との接続を切りますか？',
    })
    await asked.getByRole('button', { name: '接続を切る' }).click()
    await expect(asked).toHaveCount(0)
    await expect(settings.getByText('まだつないでいません。')).toBeVisible()
    await expect(
      settings.getByRole('button', { name: '接続を切る' }),
    ).toBeDisabled()
    expect(
      (
        await use(owner, access, 'record_meal', {
          note: 'x',
          mealKind: 'lunch',
        })
      ).status,
    ).toBe(401)
  })
}

test('ChatGPT is refused by the owner, and anyone else by the page', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/life')
  const back = await answer(page, '許可しない')
  expect(back.searchParams.get('error')).toBe('access_denied')
  expect(back.searchParams.has('code')).toBe(false)

  await page.goto(connectPath.replace('chatgpt.com', 'evil.example'))
  const main = page.getByRole('main')
  await main.getByRole('button', { name: '許可する' }).click()
  await expect(main.getByRole('alert')).toContainText('受け付けられません')
  expect(new URL(page.url()).pathname).toBe('/connect/chatgpt')
})

test('signed out, the owner signs in and comes back to allow it', async ({
  page,
  owner,
}) => {
  owner.backend.browser = new CookieJar()
  await page.goto(connectPath)
  const main = page.getByRole('main')
  await main.getByRole('link', { name: 'ログインへ' }).click()
  // What is typed before the page is ready is lost.
  await page.waitForLoadState('networkidle')
  await page.getByLabel('メールアドレス').fill(owner.email)
  await page.getByLabel('パスワード', { exact: true }).fill(owner.password)
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
  await page.waitForURL('**/connect/chatgpt?**')
  const back = await answer(page, '許可する')
  expect(back.searchParams.get('state')).toBe('oauth_s_1/2=')
  expect(back.searchParams.has('code')).toBe(true)
})
