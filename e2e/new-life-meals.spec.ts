import { expect, test } from './support/fixtures'
import { Food } from './support/food'

// 食事 in the new UI (試作), opened from 生活's right column, against the
// real API: the meal and cooking records and their photos, encrypted
// with the owner's keys.

// A 1×1 PNG.
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

test('食事: opened from 生活, a meal with a photo added and edited in a window', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/life')
  await page
    .getByTestId('new-right')
    .getByRole('navigation', { name: '記録' })
    .getByRole('link', { name: /食事/ })
    .click()
  await expect(page).toHaveURL(/\/new\/life\/meals$/)
  const main = page.getByRole('main')
  await expect(main.getByText('記録はありません。')).toBeVisible()

  // Said what is missing, in the window.
  await main.getByRole('button', { name: '食事を記録' }).click()
  const add = page.getByRole('dialog', { name: '食事を記録' })
  await add.getByRole('button', { name: '保存する' }).click()
  await expect(add.getByRole('alert')).toHaveText(
    '食べた内容を入れてください。',
  )
  await add.getByLabel('食べた内容・料理名').fill('定食')
  await add.getByLabel('金額（円）').fill('800')
  await add.getByLabel('写真を追加').setInputFiles({
    name: 'teishoku.png',
    mimeType: 'image/png',
    buffer: pixel,
  })
  await expect(add.getByRole('img', { name: '追加する写真1' })).toBeVisible()
  await add.getByRole('button', { name: '保存する' }).click()
  await expect(add).toHaveCount(0)
  await expect(main.getByText('保存しました。')).toBeVisible()
  const list = main.getByRole('list', { name: '食事の一覧' })
  const meal = list.getByRole('listitem', { name: '定食' })
  await expect(meal).toContainText('800円')
  await expect(meal.getByRole('img', { name: '定食の写真1' })).toBeVisible()
  expect(await food.list('meals')).toEqual([
    expect.objectContaining({ content: '定食', amount: 800 }),
  ])

  // Edited: the photo taken out, the price changed.
  await meal.getByRole('button', { name: '定食を編集' }).click()
  const edit = page.getByRole('dialog', { name: '記録を編集' })
  await expect(edit.getByLabel('金額（円）')).toHaveValue('800')
  await edit.getByRole('button', { name: 'この写真を外す' }).click()
  await edit.getByLabel('金額（円）').fill('750')
  await edit.getByRole('button', { name: '保存する' }).click()
  await expect(edit).toHaveCount(0)
  await expect(list.getByRole('listitem', { name: '定食' })).toContainText(
    '750円',
  )
  expect(await food.list('meals')).toEqual([
    expect.objectContaining({ content: '定食', amount: 750, photos: [] }),
  ])

  await page.getByRole('link', { name: '生活に戻る' }).click()
  await expect(page).toHaveURL(/\/new\/life$/)
})

test('自炊: the cost per meal, and a new one added', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  await food.add('cooking', {
    content: 'カレー',
    amount: 1000,
    recipe: '野菜を煮込む',
    recordedOn: '2026-10-27',
    timesEaten: 4,
  })
  await owner.enter(page, '/new/life/meals')
  const main = page.getByRole('main')
  await main
    .getByRole('radiogroup', { name: '記録の種類' })
    .getByText('自炊', { exact: true })
    .click()
  const list = main.getByRole('list', { name: '自炊の一覧' })
  const curry = list.getByRole('listitem', { name: 'カレー' })
  await expect(curry).toContainText('1,000円')
  await expect(curry).toContainText('一食あたり 250円')
  await expect(curry).toContainText('野菜を煮込む')

  await main.getByRole('button', { name: '自炊を記録' }).click()
  const add = page.getByRole('dialog', { name: '自炊を記録' })
  await add.getByLabel('食べた内容・料理名').fill('シチュー')
  await add.getByLabel('材料費（円）').fill('900')
  await add.getByLabel('食べた回数').fill('3')
  await add.getByRole('button', { name: '保存する' }).click()
  await expect(add.getByRole('alert')).toHaveText('レシピを入れてください。')
  await add.getByLabel('レシピ').fill('煮込む')
  await add.getByRole('button', { name: '保存する' }).click()
  await expect(add).toHaveCount(0)
  await expect(list.getByRole('listitem', { name: 'シチュー' })).toContainText(
    '一食あたり 300円',
  )
})

test('生活 leads to 食事 from the day as well', async ({ page, owner }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/new/life')
  await page.getByRole('link', { name: '写真・自炊・ほかの日の食事' }).click()
  await expect(page).toHaveURL(/\/new\/life\/meals$/)
})

test('a meal is deleted with its photos, after asking', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  await food.add('meals', {
    content: 'ラーメン',
    amount: 900,
    recordedOn: '2026-12-20',
  })
  await food.add('meals', {
    content: '定食',
    amount: 800,
    recordedOn: '2026-12-21',
  })
  await owner.enter(page, '/new/life/meals')
  const list = page.getByRole('list', { name: '食事の一覧' })
  // A photo added on the page, so its bytes are kept on the server.
  await list.getByRole('button', { name: '定食を編集' }).click()
  const edit = page.getByRole('dialog', { name: '記録を編集' })
  await edit
    .getByLabel('写真を追加')
    .setInputFiles({
      name: 'teishoku.png',
      mimeType: 'image/png',
      buffer: pixel,
    })
  await edit.getByRole('button', { name: '保存する' }).click()
  await expect(edit).toHaveCount(0)

  await list.getByRole('button', { name: '定食を削除' }).click()
  const asking = page.getByRole('dialog', { name: '「定食」を削除しますか？' })
  await expect(asking).toContainText('2026-12-21の記録です。')
  await expect(asking).toContainText('写真1枚も一緒に消え')
  // Closed, nothing is deleted.
  await asking.getByRole('button', { name: '閉じる' }).click()
  await expect(asking).toHaveCount(0)
  await expect(list.locator(':scope > li')).toHaveCount(2)

  await list.getByRole('button', { name: '定食を削除' }).click()
  await asking.getByRole('button', { name: '削除する' }).click()
  await expect(asking).toHaveCount(0)
  await expect(page.getByText('削除しました。')).toBeVisible()
  await expect(list.locator(':scope > li')).toHaveCount(1)
  expect(await food.list('meals')).toEqual([
    expect.objectContaining({ content: 'ラーメン' }),
  ])
})
