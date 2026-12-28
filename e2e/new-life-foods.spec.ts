import { expect, test } from './support/fixtures'
import { Food } from './support/food'

// いつもの食べ物: foods eaten again and again (納豆 50g), kept once and
// chosen when a meal is recorded, against the real API (encrypted with the
// owner's keys).

const natto = { name: '納豆', quantity: 50, unit: 'g', price: 40 }
const rice = { name: 'ご飯', quantity: 150, unit: 'g', price: null }

for (const width of [390, 1440]) {
  test(`いつもの食べ物 are added, changed and deleted at ${width}px`, async ({
    page,
    owner,
  }) => {
    const food = await Food.of(owner)
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/life/meals')
    const main = page.getByRole('main')
    await main.getByRole('link', { name: 'いつもの食べ物' }).click()
    await expect(page).toHaveURL(/\/life\/foods$/)
    await expect(
      main.getByText('いつもの食べ物・飲み物はまだありません。'),
    ).toBeVisible()

    // Added: a quantity of 0 is not kept.
    await main.getByRole('button', { name: 'いつものを追加' }).click()
    const add = page.getByRole('dialog', { name: 'いつものを追加' })
    await add.getByLabel('名前').fill('納豆')
    await add.getByLabel('量', { exact: true }).fill('0')
    await expect(add.getByRole('alert')).toBeVisible()
    await expect(add.getByRole('button', { name: '保存する' })).toBeDisabled()
    await add.getByLabel('量', { exact: true }).fill('50')
    await expect(add.getByLabel('単位')).toHaveValue('g')
    await add.getByLabel('金額（円・任意）').fill('40')
    await add.getByRole('button', { name: '保存する' }).click()
    await expect(add).toHaveCount(0)
    const list = main.getByRole('list', {
      name: 'いつもの食べ物・飲み物の一覧',
    })
    await expect(list.getByRole('listitem', { name: '納豆' })).toContainText(
      '50g ・ 40円',
    )

    // Without a price.
    await main.getByRole('button', { name: 'いつものを追加' }).click()
    await add.getByLabel('名前').fill('ご飯')
    await add.getByLabel('量', { exact: true }).fill('150')
    await add.getByRole('button', { name: '保存する' }).click()
    await expect(add).toHaveCount(0)
    await expect(list.getByRole('listitem', { name: 'ご飯' })).toContainText(
      '金額なし',
    )

    // Changed, then deleted (asked first).
    await list.getByRole('button', { name: '納豆を編集' }).click()
    const edit = page.getByRole('dialog', { name: 'いつものを編集' })
    await expect(edit.getByLabel('量', { exact: true })).toHaveValue('50')
    await edit.getByLabel('金額（円・任意）').fill('45')
    await edit.getByRole('button', { name: '保存する' }).click()
    await expect(edit).toHaveCount(0)
    await expect(list.getByRole('listitem', { name: '納豆' })).toContainText(
      '45円',
    )
    await list.getByRole('button', { name: 'ご飯を削除' }).click()
    const ask = page.getByRole('dialog', { name: '「ご飯」を削除しますか？' })
    await ask.getByRole('button', { name: '削除する' }).click()
    await expect(ask).toHaveCount(0)
    await expect(list.getByRole('listitem')).toHaveCount(1)

    expect(
      (await food.foods.list()).map((f) => [f.name, f.quantity, f.price]),
    ).toEqual([['納豆', 50, 45]])
  })
}

test('a meal is recorded from いつもの, its amounts and price in step', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  await food.foods.add('00000000-0000-4000-8000-000000000001', natto)
  await food.foods.add('00000000-0000-4000-8000-000000000002', rice)
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/life/meals')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: '食事を記録' }).click()
  const add = page.getByRole('dialog', { name: '食事を記録' })
  await add
    .getByRole('radiogroup', { name: 'どの食事' })
    .getByText('昼食')
    .click()
  const foods = add.getByRole('group', { name: 'いつもの' })
  await foods.getByText('納豆 50g').click()
  await expect(foods.getByRole('checkbox', { name: '納豆 50g' })).toBeChecked()
  const eaten = add.getByRole('list', { name: 'この食事の食べ物' })
  await expect(eaten.getByRole('textbox', { name: '納豆の量' })).toHaveValue(
    '50',
  )
  await expect(add.getByLabel('金額（円）')).toHaveValue('40')
  // Twice as much: twice the price.
  await eaten.getByRole('textbox', { name: '納豆の量' }).fill('100')
  await expect(eaten).toContainText('80円')
  await expect(add.getByLabel('金額（円）')).toHaveValue('80')
  await foods.getByText('ご飯 150g').click()
  await expect(eaten).toContainText('金額なし')
  // Nothing more need be written beside them.
  await expect(add.getByLabel('そのほか・メモ（任意）')).toHaveValue('')
  await add.getByRole('button', { name: '保存する' }).click()
  await expect(add).toHaveCount(0)
  const list = main.getByRole('region', { name: '食事の一覧' })
  const meal = list.getByRole('listitem', { name: '納豆 100g、ご飯 150g' })
  await expect(meal).toContainText('80円')
  const [kept] = await food.list('meals')
  expect(kept).toMatchObject({
    content: '',
    amount: 80,
    items: [
      { name: '納豆', quantity: 100, unit: 'g', price: 80 },
      { name: 'ご飯', quantity: 150, unit: 'g', price: null },
    ],
  })

  // Edited: one taken out, a note written.
  await meal.getByRole('button', { name: '納豆 100g、ご飯 150gを編集' }).click()
  const edit = page.getByRole('dialog', { name: '記録を編集' })
  await expect(edit.getByRole('checkbox', { name: 'ご飯 150g' })).toBeChecked()
  await edit.getByText('ご飯 150g').click()
  await edit.getByLabel('そのほか・メモ（任意）').fill('みそ汁')
  await edit.getByRole('button', { name: '保存する' }).click()
  await expect(edit).toHaveCount(0)
  await expect(
    list.getByRole('listitem', { name: '納豆 100g\nみそ汁' }),
  ).toBeVisible()
})

for (const width of [390, 1440]) {
  test(`a drink is kept with its nutrients, and recorded, at ${width}px`, async ({
    page,
    owner,
  }) => {
    const food = await Food.of(owner)
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/life/foods')
    const main = page.getByRole('main')
    await main.getByRole('button', { name: 'いつものを追加' }).click()
    const add = page.getByRole('dialog', { name: 'いつものを追加' })
    const save = add.getByRole('button', { name: '保存する' })
    await add.getByText('飲み物', { exact: true }).click()
    await expect(add.getByRole('radio', { name: '飲み物' })).toBeChecked()
    await add.getByLabel('名前').fill('カフェオレ')
    await expect(add.getByLabel('数', { exact: true })).toHaveValue('1')
    // Not kept until it says how much one is.
    await expect(save).toBeDisabled()
    await add.getByLabel('1つの量（ml）').fill('500')
    await add.getByLabel('金額（円・任意）').fill('150')
    await add.getByLabel('エネルギー（kcal）').fill('-1')
    await expect(add.getByRole('alert')).toBeVisible()
    await expect(save).toBeDisabled()
    await add.getByLabel('エネルギー（kcal）').fill('190')
    await add.getByLabel('食塩相当量（g）').fill('0.5')
    await add.getByLabel('脂質（g）').fill('0')
    await save.click()
    await expect(add).toHaveCount(0)
    const kept = main.getByRole('listitem', { name: 'カフェオレ' })
    await expect(kept).toContainText('500ml ・ 150円')
    await expect(kept).toContainText(
      'エネルギー 190kcal、脂質 0g、食塩相当量 0.5g',
    )

    // A nutrient emptied is not known any more.
    await kept.getByRole('button', { name: 'カフェオレを編集' }).click()
    const edit = page.getByRole('dialog', { name: 'いつものを編集' })
    await expect(edit.getByRole('radio', { name: '飲み物' })).toBeChecked()
    await expect(edit.getByLabel('脂質（g）')).toHaveValue('0')
    await edit.getByLabel('脂質（g）').fill('')
    await edit.getByRole('button', { name: '保存する' }).click()
    await expect(edit).toHaveCount(0)
    await expect(kept).not.toContainText('脂質')

    // Two of them at a meal: everything twice.
    await page.goto('/life/meals')
    await main.getByRole('button', { name: '食事を記録' }).click()
    const meal = page.getByRole('dialog', { name: '食事を記録' })
    await meal
      .getByRole('radiogroup', { name: 'どの食事' })
      .getByText('昼食')
      .click()
    await meal.getByText('カフェオレ 500ml').click()
    await meal.getByRole('textbox', { name: 'カフェオレの数' }).fill('2')
    await expect(meal.getByLabel('金額（円）')).toHaveValue('300')
    await meal.getByRole('button', { name: '保存する' }).click()
    await expect(meal).toHaveCount(0)
    await expect(
      main.getByRole('listitem', { name: 'カフェオレ 500ml×2' }),
    ).toContainText('300円')
    const [recorded] = await food.list('meals')
    expect(recorded.items).toMatchObject([
      { quantity: 2, ml: 500, price: 300, nutrients: { energy: 380, salt: 1 } },
    ])
  })
}

test('from 生活, a meal of いつもの in two presses; deleting the food keeps the meal', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  const kept = await food.foods.add(
    '00000000-0000-4000-8000-000000000001',
    natto,
  )
  await page.setViewportSize({ width: 390, height: 900 })
  await owner.enter(page, '/life')
  const meals = page
    .getByRole('list', { name: '今日の生活' })
    .getByRole('listitem', { name: '食事', exact: true })
  await meals.getByRole('button', { name: '食事を記録' }).click()
  const add = page.getByRole('dialog', { name: '食事を記録' })
  await add
    .getByRole('radiogroup', { name: 'どの食事' })
    .getByText('昼食')
    .click()
  await add.getByText('納豆 50g').click()
  await add.getByRole('button', { name: '記録する' }).click()
  await expect(add).toHaveCount(0)
  await expect(
    meals.getByRole('list', { name: '今日の食事' }).getByRole('listitem'),
  ).toHaveText([/納豆 50g40円$/])

  // The food goes; the meal keeps what it was, and can let it go.
  await food.foods.remove(kept)
  // The keys are open in this tab: no password asked again.
  await page.goto('/life/meals')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: '納豆 50gを編集' }).click()
  const edit = page.getByRole('dialog', { name: '記録を編集' })
  await expect(
    edit.getByText('いつもの食べ物・飲み物はまだありません。'),
  ).toBeVisible()
  await expect(edit.getByRole('textbox', { name: '納豆の量' })).toHaveValue(
    '50',
  )
  await edit.getByRole('button', { name: '納豆を外す' }).click()
  await expect(
    edit.getByRole('list', { name: 'この食事の食べ物' }),
  ).toHaveCount(0)
})

for (const width of [390, 1440]) {
  test(`other nutrients are chosen from a group or searched at ${width}px`, async ({
    page,
    owner,
  }) => {
    const food = await Food.of(owner)
    await food.foods.add('00000000-0000-4000-8000-000000000001', natto)
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/life/foods')
    const kept = page.getByRole('main').getByRole('listitem', { name: '納豆' })
    await kept.getByRole('button', { name: '納豆を編集' }).click()
    const edit = page.getByRole('dialog', { name: 'いつものを編集' })
    const found = edit.getByRole('list', { name: '栄養素の候補' })
    await edit.getByLabel('分類').selectOption('必須アミノ酸')
    await expect(found.getByRole('checkbox')).toHaveCount(9)
    await found.getByText('ロイシン', { exact: true }).click()
    await edit.getByLabel('ロイシン（mg）', { exact: true }).fill('600')
    await edit.getByLabel('栄養素を探す').fill('びたみんk')
    await expect(found.getByRole('listitem')).toHaveText([
      'ビタミンK',
      'ビタミンK1',
      'ビタミンK2',
    ])
    await found.getByText('ビタミンK2', { exact: true }).click()
    await edit.getByLabel('ビタミンK2（μg）').fill('300.5')
    await found.getByText('ビタミンK1', { exact: true }).click()
    await edit.getByLabel('ビタミンK1（μg）').fill('-1')
    await expect(edit.getByRole('alert')).toBeVisible()
    // One taken out is neither kept nor in the way.
    await found.getByText('ビタミンK1', { exact: true }).click()
    await expect(edit.getByRole('alert')).toHaveCount(0)
    await edit.getByLabel('栄養素を探す').fill('カルシウム')
    await expect(edit.getByText('見つかりません。')).toBeVisible()
    await edit.getByRole('button', { name: '保存する' }).click()
    await expect(edit).toHaveCount(0)
    await expect(kept).toContainText('ロイシン 600mg、ビタミンK2 300.5μg')
    expect((await food.foods.list())[0].nutrients).toEqual({
      leucine: 600,
      vitaminK2: 300.5,
    })

    // Edited again, those it has have their fields.
    await kept.getByRole('button', { name: '納豆を編集' }).click()
    await expect(edit.getByLabel('ビタミンK2（μg）')).toHaveValue('300.5')
  })
}
