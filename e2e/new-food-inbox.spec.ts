import { expect, test } from './support/fixtures'
import { CookieJar } from './support/cookie-jar'
import { Food } from './support/food'

// ChatGPT から追加: the write-only key made in the settings, a food put in
// with it alone (as a GPT's action does, without the owner's session),
// and the food in いつもの食べ物 the next time the page reads them.

for (const width of [390, 1440]) {
  test(`a food put in with the key is added to いつもの食べ物 at ${width}px`, async ({
    page,
    owner,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    // The keys opened once, as the foods are read with them.
    await owner.enter(page, '/life/foods')
    await page.goto('/settings/assistant')
    // Beside the list on a wide screen, in the middle on a phone.
    const settings =
      width > 1000 ? page.getByTestId('new-right') : page.getByRole('main')
    await expect(settings.getByText('合言葉はまだありません。')).toBeVisible()
    await expect(
      settings.getByRole('button', { name: '使えなくする' }),
    ).toBeDisabled()
    await settings.getByRole('button', { name: '新しい合言葉を作る' }).click()
    const field = settings.getByLabel('合言葉', { exact: true })
    await expect(field).toHaveValue(/^hk_/)
    const token = await field.inputValue()
    await expect(settings.getByText(/^合言葉を使えます/)).toBeVisible()
    await expect(settings.getByLabel('取り込む URL')).toHaveValue(
      /\/api\/v1\/drop\/openapi\.json$/,
    )

    const drop = (key: string) =>
      owner.backend.fetch(
        '/api/v1/drop/foods',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: 'プロテインバー',
            quantity: 1,
            unit: '本',
            price: 150,
            nutrients: { energy: 200, protein: 15 },
          }),
        },
        new CookieJar(),
      )
    expect((await drop(token)).status).toBe(201)

    await page.goto('/life/foods')
    const main = page.getByRole('main')
    const list = main.getByRole('list', {
      name: 'いつもの食べ物・飲み物の一覧',
    })
    const bar = list.getByRole('listitem', { name: 'プロテインバー' })
    await expect(bar).toContainText('1本')
    await expect(bar).toContainText('150円')
    await expect(bar).toContainText('200kcal')
    await expect(
      main.getByText('ChatGPT から 1 件追加しました。'),
    ).toBeVisible()
    // Kept in the records, encrypted; the inbox is empty.
    expect(await (await Food.of(owner)).foods.list()).toEqual([
      expect.objectContaining({ name: 'プロテインバー', price: 150 }),
    ])
    await page.reload()
    await expect(bar).toBeVisible()
    await expect(main.getByText('ChatGPT から 1 件追加しました。')).toHaveCount(
      0,
    )

    // Made anew, the key before stops working; given up, none works.
    await page.goto('/settings/assistant')
    await settings.getByRole('button', { name: '新しい合言葉を作る' }).click()
    const again = page.getByRole('dialog', {
      name: '新しい合言葉を作りますか？',
    })
    await again.getByRole('button', { name: '作り直す' }).click()
    await expect(again).toHaveCount(0)
    await expect(field).not.toHaveValue(token)
    const second = await field.inputValue()
    expect((await drop(token)).status).toBe(401)
    await settings.getByRole('button', { name: '使えなくする' }).click()
    const off = page.getByRole('dialog', { name: '合言葉を使えなくしますか？' })
    await off.getByRole('button', { name: '使えなくする' }).click()
    await expect(off).toHaveCount(0)
    await expect(settings.getByText('合言葉はまだありません。')).toBeVisible()
    expect((await drop(second)).status).toBe(401)
  })
}

test('a meal told to ChatGPT is among the meals, its usual food filled in', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  await food.foods.add(crypto.randomUUID(), {
    name: '納豆',
    quantity: 50,
    unit: 'g',
    price: 40,
    nutrients: { energy: 100 },
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  // The keys opened once: the settings do not ask for them.
  await owner.enter(page, '/life')
  await page.goto('/settings/assistant')
  const settings = page.getByTestId('new-right')
  await settings.getByRole('button', { name: '新しい合言葉を作る' }).click()
  const field = settings.getByLabel('合言葉', { exact: true })
  await expect(field).toHaveValue(/^hk_/)
  const response = await owner.backend.fetch(
    '/api/v1/drop/meals',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await field.inputValue()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        foods: [{ name: '納豆' }, { name: 'ご飯', quantity: 150, unit: 'g' }],
        note: '昼食',
      }),
    },
    new CookieJar(),
  )
  expect(response.status).toBe(201)

  await page.goto('/life/meals')
  const main = page.getByRole('main')
  await expect(
    main.getByText('ChatGPT から食事を 1 件記録しました。'),
  ).toBeVisible()
  const meal = main.getByRole('listitem').filter({ hasText: '納豆 50g' })
  await expect(meal).toHaveCount(1)
  await expect(meal).toContainText('ご飯 150g')
  await expect(meal).toContainText('昼食')
  await expect(meal).toContainText('40円')
  // Moved once: read again, it is there and said no more.
  await page.reload()
  await expect(meal).toHaveCount(1)
  await expect(main.getByText(/^ChatGPT から食事を/)).toHaveCount(0)
  const { recordedOn } = (await response.json()) as { recordedOn: string }
  expect(await food.list('meals')).toEqual([
    expect.objectContaining({
      recordedOn,
      amount: 40,
      items: [
        expect.objectContaining({ name: '納豆', nutrients: { energy: 100 } }),
        expect.objectContaining({ name: 'ご飯', itemId: null }),
      ],
    }),
  ])
})
