import { expect, test } from './support/fixtures'
import { Food } from './support/food'

// Meal and cooking records, against the real API: the records and their
// photos are encrypted with the owner's keys before they are sent.

// A 1×1 PNG.
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

for (const width of [390, 1280]) {
  test(`food records can be saved and edited at ${width}px`, async ({
    page,
    owner,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    const food = await Food.of(owner)
    await food.add('cooking', {
      content: 'カレー',
      amount: 1000,
      recipe: '野菜を煮込む',
      recordedOn: '2026-10-27',
      timesEaten: 0,
    })
    await owner.enter(page, '/old/meals')
    await expect(
      page.getByRole('navigation').getByRole('link', { name: '食事・自炊' }),
    ).toHaveAttribute('aria-current', 'page')
    await page.getByRole('button', { name: '食事を登録' }).click()
    await page.getByLabel('食べた内容・料理名').fill('定食')
    await page.getByLabel('金額（円）').fill('800')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(
      page.getByRole('heading', { name: '定食', exact: true }),
    ).toBeVisible()
    expect(await food.list('meals')).toEqual([
      expect.objectContaining({ content: '定食', amount: 800 }),
    ])
    await page.getByRole('button', { name: '自炊記録', exact: true }).click()
    await expect(page.getByText('一食あたり：未計算（0回）')).toBeVisible()
    await page.getByRole('button', { name: 'カレーを編集' }).click()
    await page.getByLabel('食べた回数').fill('3')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.getByText('一食あたり：333.33円')).toBeVisible()
    expect(await food.list('cooking')).toEqual([
      expect.objectContaining({ content: 'カレー', timesEaten: 3 }),
    ])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}

/** The photo bytes the server keeps. */
const keptPhotos = (backend: {
  media: { objects: Map<string, Uint8Array> }
}) => [...backend.media.objects.values()]

test('a meal gets photos, encrypted before they are sent', async ({
  page,
  owner,
  backend,
}) => {
  await owner.enter(page, '/old/meals')
  await page.getByRole('button', { name: '食事を登録' }).click()
  await page.getByLabel('食べた内容・料理名').fill('ラーメン')
  await page.getByLabel('金額（円）').fill('900')
  await page
    .getByLabel('写真を追加')
    .setInputFiles({ name: 'ramen.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.getByRole('img', { name: '追加する写真1' })).toBeVisible()
  await page.getByRole('button', { name: '保存', exact: true }).click()

  // Read back and decrypted in the browser.
  await expect(page.getByRole('img', { name: 'ラーメンの写真1' })).toBeVisible()
  // Sent once, and the server holds no image it could open.
  const kept = keptPhotos(backend)
  expect(kept).toHaveLength(1)
  const head = Buffer.from(kept[0].slice(0, 12)).toString('latin1')
  expect(head).not.toMatch(/PNG|RIFF|JFIF|\xff\xd8/)
  const meals = await (await Food.of(owner)).list('meals')
  expect(meals).toHaveLength(1)
  expect(meals[0].photos).toHaveLength(1)
})

test('a photo that failed is sent again without a second record', async ({
  page,
  owner,
  backend,
}) => {
  await owner.enter(page, '/old/meals')
  // The first upload fails; the next goes through.
  let uploads = 0
  await page.route('**/api/v1/blobs/*', (route) =>
    route.request().method() === 'PUT' && ++uploads === 1
      ? route.fulfill({ status: 500, json: {} })
      : route.fallback(),
  )
  await page.getByRole('button', { name: '食事を登録' }).click()
  await page.getByLabel('食べた内容・料理名').fill('カレー')
  await page.getByLabel('金額（円）').fill('700')
  await page
    .getByLabel('写真を追加')
    .setInputFiles({ name: 'curry.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.getByRole('img', { name: '追加する写真1' })).toBeVisible()
  const save = page.getByRole('button', { name: '保存', exact: true })
  await save.click()
  await expect(page.getByRole('alert')).toContainText('残りを反映します')
  // The form now edits the saved record.
  await expect(page.getByRole('heading', { name: '記録を編集' })).toBeVisible()
  await save.click()
  await expect(page.getByText('保存しました。')).toBeVisible()
  expect(uploads).toBe(2)
  const meals = await (await Food.of(owner)).list('meals')
  expect(meals).toHaveLength(1)
  expect(meals[0]).toMatchObject({ content: 'カレー' })
  expect(meals[0].photos).toHaveLength(1)
  expect(keptPhotos(backend)).toHaveLength(1)
})
