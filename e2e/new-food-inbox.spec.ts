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
