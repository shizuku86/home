import { expect, test } from './support/fixtures'
import { Food } from './support/food'

// 食事の栄養素: a food added for one meal alone with its nutrients, one of
// いつもの changed for that meal alone, and all of them seen added up.

for (const width of [390, 1440]) {
  test(`a meal keeps and shows its nutrients in detail at ${width}px`, async ({
    page,
    owner,
  }) => {
    const food = await Food.of(owner)
    await food.foods.add('00000000-0000-4000-8000-000000000001', {
      name: '納豆',
      quantity: 50,
      unit: 'g',
      price: 40,
      nutrients: { energy: 100 },
      nutrientSource: '商品のラベル',
    })
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/life/meals')
    const main = page.getByRole('main')
    await main.getByRole('button', { name: '食事を記録' }).click()
    const add = page.getByRole('dialog', { name: '食事を記録' })
    await add
      .getByRole('radiogroup', { name: 'どの食事' })
      .getByText('昼食')
      .click()
    await add.getByText('納豆 50g').click()
    const eaten = add.getByRole('list', { name: 'この食事の食べ物' })

    // Taken out of the meal by ×, as いつもの is unchecked with it.
    await eaten.getByRole('button', { name: '納豆を外す' }).click()
    await expect(eaten).toHaveCount(0)
    await expect(
      add.getByRole('checkbox', { name: '納豆 50g' }),
    ).not.toBeChecked()
    await add.getByText('納豆 50g').click()

    // One of いつもの, for this meal: twice as much, and more known of it.
    await eaten.getByRole('textbox', { name: '納豆の量' }).fill('100')
    await eaten.getByRole('button', { name: '納豆の栄養素などを編集' }).click()
    const natto = page.getByRole('dialog', { name: '納豆（この食事の分）' })
    await expect(natto.getByLabel('エネルギー（kcal）')).toHaveValue('200')
    await natto.getByLabel('カルシウム（mg）').fill('91')
    // Enter saves neither window.
    await natto.getByLabel('カルシウム（mg）').press('Enter')
    await expect(natto).toBeVisible()
    await natto.getByRole('button', { name: '保存する' }).click()
    await expect(natto).toHaveCount(0)
    await expect(add).toBeVisible()

    // One that is not among them.
    await add
      .getByRole('button', { name: 'この食事だけの食べ物を追加' })
      .click()
    const curry = page.getByRole('dialog', {
      name: 'この食事だけの食べ物を追加',
    })
    await curry.getByLabel('名前').fill('カレー')
    await curry.getByLabel('量', { exact: true }).fill('1')
    await curry.getByLabel('単位').fill('皿')
    await curry.getByLabel('エネルギー（kcal）').fill('700')
    await curry.getByLabel('栄養素を探す').fill('びたみんk')
    await curry
      .getByRole('list', { name: '栄養素の候補' })
      .getByText('ビタミンK', { exact: true })
      .click()
    await curry.getByLabel(/^ビタミンK（/).fill('12')
    await curry.getByRole('button', { name: '保存する' }).click()
    await expect(curry).toHaveCount(0)
    await expect(eaten.getByRole('listitem')).toHaveCount(2)
    await add.getByRole('button', { name: '保存する' }).click()
    await expect(add).toHaveCount(0)

    const meal = main.getByRole('listitem', { name: '納豆 100g、カレー 1皿' })
    await expect(meal).toContainText('900kcal')
    await meal
      .getByRole('button', { name: '納豆 100g、カレー 1皿の栄養素' })
      .click()
    const shown = page.getByRole('dialog', { name: '栄養素' })
    await expect(shown.getByRole('region', { name: '基本' })).toContainText(
      '900kcal',
    )
    await expect(shown).toContainText('ビタミンK')
    const sources = shown.getByRole('region', { name: '食べ物ごとの出典' })
    await expect(sources).toContainText('商品のラベル')
    await expect(sources).toContainText('出典の記載なし')
    await shown.getByRole('button', { name: '閉じる' }).click()
    await expect(shown).toHaveCount(0)

    // いつもの is as it was.
    expect((await food.foods.list())[0]).toMatchObject({
      quantity: 50,
      nutrients: { energy: 100 },
    })
  })
}
