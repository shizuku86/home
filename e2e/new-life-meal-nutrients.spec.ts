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

for (const width of [390, 1440]) {
  test(`a dish is recorded with the foods in it at ${width}px`, async ({
    page,
    owner,
  }) => {
    const food = await Food.of(owner)
    await food.foods.add('00000000-0000-4000-8000-000000000001', {
      name: '牛肉',
      quantity: 100,
      unit: 'g',
      price: 300,
      nutrients: { energy: 250 },
    })
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/life/meals')
    const main = page.getByRole('main')
    await main.getByRole('button', { name: '食事を記録' }).click()
    const add = page.getByRole('dialog', { name: '食事を記録' })
    await add
      .getByRole('radiogroup', { name: 'どの食事' })
      .getByText('夕食')
      .click()
    await add.getByRole('button', { name: '料理を追加' }).click()
    const dish = page.getByRole('dialog', { name: '料理を追加' })
    const keep = dish.getByRole('button', { name: '食事に入れる' })
    await dish.getByLabel('料理の名前').fill('肉じゃが')
    // Not without what is in it.
    await expect(keep).toBeDisabled()
    await dish.getByText('牛肉 100g').click()
    await dish.getByRole('textbox', { name: '牛肉の量' }).fill('80')
    await dish.getByRole('button', { name: '食材を追加' }).click()
    const potato = page.getByRole('dialog', { name: '食材を追加' })
    await potato.getByLabel('名前').fill('じゃがいも')
    await potato.getByLabel('量', { exact: true }).fill('120')
    await potato.getByLabel('エネルギー（kcal）').fill('70')
    await potato.getByRole('button', { name: '保存する' }).click()
    await expect(potato).toHaveCount(0)
    await expect(
      dish.getByRole('list', { name: 'この料理の食材' }).getByRole('listitem'),
    ).toHaveCount(2)
    await keep.click()
    await expect(dish).toHaveCount(0)

    // The meal is still open: the same food as it is, beside the dish.
    await expect(add.getByLabel('金額（円）')).toHaveValue('240')
    await expect(
      add.getByRole('checkbox', { name: '牛肉 100g' }),
    ).not.toBeChecked()
    await add.getByText('牛肉 100g').click()
    await expect(add.getByLabel('金額（円）')).toHaveValue('540')

    // Two dishes of one name would be one.
    await add.getByRole('button', { name: '料理を追加' }).click()
    await dish.getByLabel('料理の名前').fill('肉じゃが')
    await expect(dish.getByRole('alert')).toContainText('同じ名前の料理')
    await dish.getByRole('button', { name: '閉じる' }).click()
    await expect(dish).toHaveCount(0)
    await add.getByRole('button', { name: '保存する' }).click()
    await expect(add).toHaveCount(0)

    const name = '牛肉 100g、肉じゃが（牛肉 80g、じゃがいも 120g）'
    const meal = main.getByRole('listitem', { name })
    await expect(meal.getByRole('row', { name: /^肉じゃが/ })).toContainText(
      '270kcal',
    )
    await expect(meal).toContainText('520kcal')
    await page.screenshot({ path: test.info().outputPath('dish.png') })

    // Written again: the dish as it was, one food more of it taken out.
    await meal.getByRole('button', { name: `${name}を編集` }).click()
    const edit = page.getByRole('dialog', { name: '記録を編集' })
    await edit.getByRole('button', { name: '肉じゃがの食材を編集' }).click()
    const again = page.getByRole('dialog', {
      name: '肉じゃが（この食事の料理）',
    })
    await expect(again.getByRole('textbox', { name: '牛肉の量' })).toHaveValue(
      '80',
    )
    await page.screenshot({ path: test.info().outputPath('dish-dialog.png') })
    await again.getByRole('button', { name: 'じゃがいもを外す' }).click()
    await again.getByRole('button', { name: '食事に入れる' }).click()
    await expect(again).toHaveCount(0)
    await page.screenshot({ path: test.info().outputPath('dish-form.png') })
    await edit.getByRole('button', { name: '保存する' }).click()
    await expect(edit).toHaveCount(0)
    const [kept] = await food.list('meals')
    expect(kept.amount).toBe(540)
    expect(kept.items).toEqual([
      expect.not.objectContaining({ dish: expect.anything() }),
      expect.objectContaining({ name: '牛肉', quantity: 80, dish: '肉じゃが' }),
    ])
  })
}
