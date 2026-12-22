import { encodeBookId } from '../apps/shared/book-url-id'
import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'

// The new library (試作): the books as covers in the wide middle, against
// the real API (the books are put in the owner's encrypted library first).

const book = (index: number) => ({
  isbn: isbn(`978400000${String(index).padStart(3, '0')}`),
  title: `本 ${index}`,
  authors: [{ name: '著者', role: '著者' }],
  copies: [{ quantity: 1, acquisitionCondition: 'new' }],
})

for (const width of [390, 1280]) {
  test(`the books are shown as covers at ${width}px`, async ({
    page,
    owner,
    library,
  }) => {
    const [first] = await library.addAll([book(1), book(2), book(3)])
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/new/library')
    const covers = page.getByRole('list', { name: '本の一覧' })
    await expect(covers.getByRole('listitem')).toHaveCount(3)
    await expect(page.getByRole('banner').getByText('3冊')).toBeVisible()
    for (const title of ['本 1', '本 2', '本 3'])
      await expect(covers.getByRole('link', { name: title })).toBeVisible()
    // Side by side, several to a row.
    const boxes = await covers
      .getByRole('listitem')
      .evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().top),
      )
    expect(new Set(boxes).size).toBe(1)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await covers.getByRole('link', { name: '本 1' }).click()
    await expect(page).toHaveURL(`/library/${encodeBookId(first)}`)
  })
}

for (const width of [390, 1280]) {
  test(`an empty library has 本を登録 in the middle at ${width}px`, async ({
    page,
    owner,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/new/library')
    await expect(page.getByText('まだ本はありません。')).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: '本を登録' }).click()
    await expect(page).toHaveURL(/\/library#isbn$/)
  })
}

const titled = (index: number, title: string, publisher: string) => ({
  ...book(index),
  title,
  publisher,
})

test('the search box stands right of 蔵書 in the middle, and narrows the covers', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    titled(1, '猫の本', '甲書房'),
    titled(2, '犬の本', '乙書房'),
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  const header = page.getByRole('banner')
  const box = header.getByRole('searchbox', { name: '蔵書を検索' })
  await expect(box).toBeVisible()
  // On the line of the name, to its right, inside the middle.
  const [name, field, middle] = await Promise.all([
    header.getByRole('heading', { name: '蔵書' }).boundingBox(),
    box.boundingBox(),
    page.getByRole('main').boundingBox(),
  ])
  expect(field!.x).toBeGreaterThan(name!.x + name!.width)
  expect(field!.x + field!.width).toBeLessThanOrEqual(middle!.x + middle!.width)
  expect(
    Math.abs(field!.y + field!.height / 2 - (name!.y + name!.height / 2)),
  ).toBeLessThan(20)
  // The right column has 本を登録 at its top in its place.
  const right = page.getByTestId('new-right')
  await expect(right.getByRole('searchbox')).toHaveCount(0)
  const register = right.getByRole('link', { name: '本を登録' })
  await expect(register).toBeVisible()
  const [column, button] = await Promise.all([
    right.boundingBox(),
    register.boundingBox(),
  ])
  expect(button!.y - column!.y).toBeLessThan(40)
  await box.fill('猫')
  await expect(covers.getByRole('listitem')).toHaveCount(1)
  await expect(covers.getByRole('link', { name: '猫の本' })).toBeVisible()
  await expect(page.getByText('2冊中 1冊')).toBeVisible()
  await expect(page).toHaveURL(/q=/)
  await page.getByRole('button', { name: '条件をすべて外す' }).click()
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  await expect(box).toHaveValue('')
  await register.click()
  await expect(page).toHaveURL(/\/library#isbn$/)
})

test('a phone has the search box on the line of 蔵書, and 本を登録 above the covers', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    titled(1, '猫の本', '甲書房'),
    titled(2, '犬の本', '乙書房'),
  ])
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/new/library')
  await expect(
    page.getByRole('main').getByRole('link', { name: '本を登録' }),
  ).toBeVisible()
  await page
    .getByRole('banner')
    .getByRole('searchbox', { name: '蔵書を検索' })
    .fill('犬')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await expect(covers.getByRole('listitem')).toHaveCount(1)
  await expect(covers.getByRole('link', { name: '犬の本' })).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test('a series shows once, as on the current page, and opens into its volumes', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    {
      ...book(1),
      title: '物語 1',
      seriesName: '物語',
      volumeNumber: '1',
      rating: 4,
      readingStatus: 'finished',
    },
    {
      ...book(2),
      title: '物語 2',
      seriesName: '物語',
      volumeNumber: '2',
      rating: 3,
      readingStatus: 'finished',
    },
    { ...book(3), title: '単発の本', rating: 3.7, readingStatus: 'finished' },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  // The score, as stars with the number.
  await expect(
    covers.getByRole('img', { name: '評価 3.7（5点満点）' }),
  ).toBeVisible()
  await expect(covers.getByText('平均（3.0〜4.0）')).toBeVisible()
  await covers
    .getByRole('button', { name: '物語（2冊）の巻をすべて表示' })
    .click()
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  await expect(covers.getByRole('link', { name: '物語 1' })).toBeVisible()
  await expect(covers.getByRole('link', { name: '物語 2' })).toBeVisible()
  await expect(page.getByText('シリーズ「物語」')).toBeVisible()
  await page.getByRole('button', { name: '条件をすべて外す' }).click()
  await expect(
    covers.getByRole('button', { name: '物語（2冊）の巻をすべて表示' }),
  ).toBeVisible()
})

test('絞り込み opens a window whose choices narrow the covers at once', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    titled(1, '猫の本', '甲書房'),
    titled(2, '犬の本', '乙書房'),
    titled(3, '鳥の本', '甲書房'),
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await expect(covers.getByRole('listitem')).toHaveCount(3)
  // At the top right of the middle, 並び替え beside it.
  const opener = page.getByRole('button', { name: '絞り込み' })
  const [middle, button, sorter] = await Promise.all([
    page.getByRole('main').boundingBox(),
    opener.boundingBox(),
    page.getByRole('button', { name: /^並び替え：/ }).boundingBox(),
  ])
  expect(middle!.x + middle!.width - (sorter!.x + sorter!.width)).toBeLessThan(
    40,
  )
  expect(sorter!.y - middle!.y).toBeLessThan(40)
  expect(button!.x).toBeLessThan(sorter!.x)
  await opener.click()
  const dialog = page.getByRole('dialog', { name: '絞り込み' })
  await expect(dialog).toBeVisible()
  const chip = dialog
    .getByRole('group', { name: '出版社' })
    .getByRole('checkbox', { name: '甲書房（2）' })
  // The chip is pressed; the check box under it follows.
  await dialog
    .getByRole('group', { name: '出版社' })
    .getByText('甲書房（2）')
    .click()
  await expect(chip).toBeChecked()
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  await dialog.getByRole('button', { name: '2冊を表示' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('3冊中 2冊')).toBeVisible()
  await expect(page.getByText('出版社「甲書房」')).toBeVisible()
  await expect(
    page.getByRole('button', { name: '絞り込み（1件の条件）' }),
  ).toBeVisible()
  // Kept in the address: a reload shows the same.
  await page.reload()
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  // Esc closes it too.
  await page.getByRole('button', { name: '絞り込み（1件の条件）' }).click()
  await expect(dialog).toBeVisible()
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('並び替え opens a window of orders; choosing one sorts and closes', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    titled(1, 'う', '甲書房'),
    titled(2, 'あ', '甲書房'),
    titled(3, 'い', '甲書房'),
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await expect(covers.getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: /^並び替え：/ }).click()
  const dialog = page.getByRole('dialog', { name: '並び替え' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('[aria-current="true"]')).toHaveCount(1)
  await page.waitForTimeout(500)
  await dialog.getByRole('button', { name: 'タイトル順' }).click()
  await expect(dialog).toBeHidden()
  await expect(
    page.getByRole('button', { name: '並び替え：タイトル順' }),
  ).toBeVisible()
  await expect(covers.getByRole('link')).toHaveText(['あ', 'い', 'う'])
  await expect(page).toHaveURL(/sort=title/)
})
