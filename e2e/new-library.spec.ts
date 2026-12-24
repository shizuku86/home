import type { CatalogRecord } from '../apps/shared/book-catalog'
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
    if (width < 1024) {
      // Narrow, the right column slides in from the right with the book.
      const panel = page.getByRole('dialog', { name: '右の列' })
      await expect(
        panel.getByRole('heading', { name: '本 1', level: 2 }),
      ).toBeVisible()
      await expect(
        panel.getByRole('link', { name: '詳細を開く' }),
      ).toHaveAttribute('href', `/new/library/${encodeBookId(first)}`)
      await panel.getByRole('button', { name: '右の列を閉じる' }).click()
      await expect(panel).toHaveCount(0)
    } else
      await expect(
        page
          .getByTestId('new-right')
          .getByRole('heading', { name: '本 1', level: 2 }),
      ).toBeVisible()
  })
}

for (const width of [390, 1280]) {
  test(`an empty library has 本を登録 (a window) in the middle at ${width}px`, async ({
    page,
    owner,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/new/library')
    await expect(page.getByText('まだ本はありません。')).toBeVisible()
    await page
      .getByRole('main')
      .getByRole('button', { name: '本を登録' })
      .click()
    await expect(page.getByRole('dialog', { name: '本を登録' })).toBeVisible()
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
  const register = right.getByRole('button', { name: '本を登録' })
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
  await expect(page.getByRole('dialog', { name: '本を登録' })).toBeVisible()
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
    page.getByRole('main').getByRole('button', { name: '本を登録' }),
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

test('the line over the books: まとめ方 at its left, 書影/表 then 絞り込み and 並び替え at its right', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    { ...book(1), title: '物語 1', seriesName: '物語', volumeNumber: '1' },
    { ...book(2), title: '物語 2', seriesName: '物語', volumeNumber: '2' },
    { ...book(3), title: '単発の本' },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  const grouping = page.getByRole('radiogroup', { name: 'まとめ方' })
  const layout = page.getByRole('radiogroup', { name: '表示' })
  await expect(grouping.getByRole('radio', { name: 'シリーズ' })).toBeChecked()
  await expect(layout.getByRole('radio', { name: '書影' })).toBeChecked()
  // No written name: the choices say it.
  await expect(page.getByText('まとめ方', { exact: true })).toHaveCount(0)
  const [main, group, shown, filter] = await Promise.all([
    page.getByRole('main').boundingBox(),
    grouping.boundingBox(),
    layout.boundingBox(),
    page.getByRole('button', { name: '絞り込み' }).boundingBox(),
  ])
  expect(group!.x - main!.x).toBeLessThan(24)
  expect(shown!.x).toBeGreaterThan(group!.x + group!.width + 100)
  expect(shown!.x + shown!.width).toBeLessThanOrEqual(filter!.x)
  for (const box of [shown!, filter!])
    expect(Math.abs(box.y - group!.y)).toBeLessThan(10)
  await grouping.getByText('1冊ずつ').click()
  await expect(grouping.getByRole('radio', { name: '1冊ずつ' })).toBeChecked()
  await expect(covers.getByRole('listitem')).toHaveCount(3)
  await expect(page).toHaveURL(/group=book/)
  // Pressing it again changes nothing.
  await grouping.getByText('1冊ずつ').click()
  await expect(covers.getByRole('listitem')).toHaveCount(3)
  await grouping.getByText('シリーズ').click()
  await expect(covers.getByRole('listitem')).toHaveCount(2)
})

test('表 shows the books as a table, a series as one row', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    { ...book(1), title: '物語 1', seriesName: '物語', volumeNumber: '1' },
    { ...book(2), title: '物語 2', seriesName: '物語', volumeNumber: '2' },
    {
      ...book(3),
      title: '単発の本',
      publisher: '甲書房',
      readingStatus: 'finished',
      rating: 4,
    },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  await page
    .getByRole('radiogroup', { name: '表示' })
    .getByText('表', { exact: true })
    .click()
  await expect(page).toHaveURL(/layout=table/)
  const table = page.getByRole('table', { name: '本の表' })
  await expect(table.getByRole('row')).toHaveCount(3)
  const row = table.getByRole('row', { name: /単発の本/ })
  await expect(row.getByRole('cell', { name: '甲書房' })).toBeVisible()
  await expect(row.getByRole('cell', { name: '読了' })).toBeVisible()
  await expect(
    row.getByRole('img', { name: '評価 4.0（5点満点）' }),
  ).toBeVisible()
  await expect(table.getByText('2冊（1〜2巻）')).toBeVisible()
  // A press anywhere on a row shows the book on the right.
  await row.getByRole('cell', { name: '甲書房' }).click()
  const right = page.getByTestId('new-right')
  await expect(
    right.getByRole('heading', { name: '単発の本', level: 2 }),
  ).toBeVisible()
  await expect(row).toHaveAttribute('aria-current', 'true')
  // A series row opens into its volumes.
  await table
    .getByRole('button', { name: '物語（2冊）の巻をすべて表示' })
    .click()
  await expect(table.getByRole('row')).toHaveCount(3)
  await expect(table.getByRole('link', { name: '物語 2' })).toBeVisible()
})

test('a book pressed shows on the right under 本を登録, its cover large and its details', async ({
  page,
  owner,
  library,
}) => {
  const [id] = await library.addAll([
    {
      ...book(1),
      title: '吾輩は猫である',
      subtitle: '上巻',
      description: '猫が人間を見る話。',
      publisher: '新潮社',
      seriesName: '猫',
      volumeNumber: '1',
      readingStatus: 'finished',
      rating: 4.5,
      genres: ['novel'],
      tags: ['名作'],
    },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const right = page.getByTestId('new-right')
  await page
    .getByRole('list', { name: '本の一覧' })
    .getByRole('link', { name: '吾輩は猫である' })
    .click()
  // The page stays: the book shows on the right.
  await expect(page).toHaveURL(/\/new\/library/)
  const detail = right.getByRole('region', { name: '本の詳細' })
  await expect(
    detail.getByRole('heading', { name: '吾輩は猫である', level: 2 }),
  ).toBeVisible()
  await expect(detail.getByText('上巻')).toBeVisible()
  await expect(detail.getByText('著者', { exact: true })).toBeVisible()
  await expect(detail.getByText('猫 1')).toBeVisible()
  await expect(detail.getByText('新潮社')).toBeVisible()
  await expect(detail.getByText('名作')).toBeVisible()
  await expect(detail.getByText('猫が人間を見る話。')).toBeVisible()
  // The score, ready to change.
  await expect(
    detail.getByLabel('評価（1.0〜5.0、小数第1位まで）'),
  ).toHaveValue('4.5')
  // Under 本を登録, the cover as wide as the column allows.
  const [register, cover, column] = await Promise.all([
    right.getByRole('button', { name: '本を登録' }).boundingBox(),
    detail.locator('.aspect-\\[2\\/3\\]').boundingBox(),
    right.boundingBox(),
  ])
  expect(cover!.y).toBeGreaterThan(register!.y + register!.height)
  expect(cover!.width).toBeGreaterThan(column!.width * 0.7)
  // The rest of the book (notes, copies, who sees it) is one press away,
  // at the foot of the column.
  await expect(
    detail.getByRole('link', { name: '詳細を開く' }),
  ).toHaveAttribute('href', `/new/library/${encodeBookId(id)}`)
  await detail.getByRole('button', { name: '閉じる' }).click()
  await expect(detail).toHaveCount(0)
})

test('the right column changes the reading status, the rating and the tags at once', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([{ ...book(1), title: '積んだ本', tags: ['名作'] }])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  await page
    .getByRole('list', { name: '本の一覧' })
    .getByRole('link', { name: '積んだ本' })
    .click()
  const detail = page
    .getByTestId('new-right')
    .getByRole('region', { name: '本の詳細' })
  const status = detail.getByRole('region', { name: '読書状態' })
  const rating = detail.getByRole('region', { name: '評価' })
  const tags = detail.getByRole('region', { name: 'タグ' })
  // 積読 cannot be rated.
  await expect(
    rating.getByText('積読の本は評価できません。', { exact: false }),
  ).toBeVisible()
  // Ready once the whole book is read.
  await expect(status.getByRole('radio', { name: '読了' })).toBeEnabled()
  await status.getByText('読了', { exact: true }).click()
  await expect(status.getByRole('status')).toHaveText('「読了」にしました。')
  await expect(status.getByRole('radio', { name: '読了' })).toBeChecked()
  await rating.getByRole('button', { name: '4点' }).click()
  await expect(rating.getByRole('status')).toHaveText('評価を保存しました。')
  await expect(rating.getByRole('button', { name: '4点' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await rating.getByLabel('評価（1.0〜5.0、小数第1位まで）').fill('3.7')
  await rating.getByRole('button', { name: '保存' }).click()
  await expect(
    rating.getByLabel('評価（1.0〜5.0、小数第1位まで）'),
  ).toHaveValue('3.7')
  // A tag is added; none can be taken off here.
  await tags.getByLabel('追加するタグ').fill('再読')
  await tags.getByRole('button', { name: '追加' }).click()
  await expect(tags.getByRole('status')).toHaveText('「再読」を追加しました。')
  await expect(tags.getByRole('listitem')).toHaveCount(2)
  await expect(tags.getByText('名作', { exact: true })).toBeVisible()
  await expect(tags.getByRole('button', { name: /を外す/ })).toHaveCount(0)
  // Saved: read again, the book is as changed.
  await page.reload()
  await page
    .getByRole('list', { name: '本の一覧' })
    .getByRole('link', { name: '積んだ本' })
    .click()
  await expect(status.getByRole('radio', { name: '読了' })).toBeChecked()
  await expect(
    rating.getByLabel('評価（1.0〜5.0、小数第1位まで）'),
  ).toHaveValue('3.7')
  // In the library's own order.
  await expect(tags.getByRole('listitem')).toHaveCount(2)
  await expect(tags.getByText('再読', { exact: true })).toBeVisible()
})

test('編集する opens a window that changes the book only when saved', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([{ ...book(1), title: '古い題', tags: ['名作'] }])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await covers.getByRole('link', { name: '古い題' }).click()
  const detail = page
    .getByTestId('new-right')
    .getByRole('region', { name: '本の詳細' })
  await detail.getByRole('button', { name: '編集する' }).click()
  const dialog = page.getByRole('dialog', { name: '本を編集' })
  const title = dialog.getByLabel('タイトル', { exact: true })
  await expect(title).toHaveValue('古い題')
  // キャンセル leaves it as it was.
  await title.fill('取り消す題')
  await dialog.getByRole('button', { name: 'キャンセル' }).click()
  await expect(dialog).toHaveCount(0)
  await detail.getByRole('button', { name: '編集する' }).click()
  await expect(title).toHaveValue('古い題')
  await title.fill('新しい題')
  // A tag can be taken off here.
  await dialog.getByRole('button', { name: 'タグ「名作」を外す' }).click()
  await dialog.getByRole('button', { name: '変更を保存' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(
    detail.getByRole('heading', { name: '新しい題', level: 2 }),
  ).toBeVisible()
  await expect(
    detail.getByRole('region', { name: 'タグ' }).getByRole('listitem'),
  ).toHaveCount(0)
  await expect(covers.getByRole('link', { name: '新しい題' })).toBeVisible()
})

test('この本を削除 asks in a window of its own, then the book is gone', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    { ...book(1), title: '消す本' },
    { ...book(2), title: '残す本' },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await covers.getByRole('link', { name: '消す本' }).click()
  const detail = page
    .getByTestId('new-right')
    .getByRole('region', { name: '本の詳細' })
  await detail.getByRole('button', { name: '編集する' }).click()
  await page
    .getByRole('dialog', { name: '本を編集' })
    .getByRole('button', { name: 'この本を削除' })
    .click()
  const ask = page.getByRole('dialog', { name: 'この本を削除しますか？' })
  await expect(ask.getByText('「消す本」の書誌情報と所持情報')).toBeVisible()
  await ask.getByRole('button', { name: '削除する' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(detail).toHaveCount(0)
  await expect(covers.getByRole('listitem')).toHaveCount(1)
  await expect(covers.getByRole('link', { name: '残す本' })).toBeVisible()
})

test('絞り込み narrows the covers by score', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([
    { ...book(1), title: '良い本', readingStatus: 'finished', rating: 4.5 },
    { ...book(2), title: 'ふつうの本', readingStatus: 'finished', rating: 3 },
    { ...book(3), title: '未評価の本' },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await expect(covers.getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: '絞り込み' }).click()
  const dialog = page.getByRole('dialog', { name: '絞り込み' })
  const rating = dialog.getByRole('group', { name: '評価' })
  await rating.getByLabel('最低').fill('4.0')
  await expect(covers.getByRole('listitem')).toHaveCount(1)
  await expect(covers.getByRole('link', { name: '良い本' })).toBeVisible()
  await rating.getByText('未評価の本', { exact: true }).click()
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  await dialog.getByRole('button', { name: '2冊を表示' }).click()
  await expect(page.getByText('評価「4.0〜、未評価」')).toBeVisible()
  await expect(page).toHaveURL(/ratingMin=4/)
})

/** A catalog answer for an ISBN, with `fields` over plain defaults. */
const record = (
  isbn13: string,
  fields: Partial<CatalogRecord> = {},
): CatalogRecord => ({
  isbn13,
  title: '本',
  subtitle: null,
  publisher: null,
  publishedDate: null,
  description: null,
  coverImageUrl: null,
  metadataSource: 'openbd',
  metadataSourceId: isbn13,
  amazonUrl: `https://www.amazon.co.jp/s?k=${isbn13}`,
  amazonProductUrl: null,
  authors: [],
  seriesHints: [],
  ...fields,
})

test('本を登録 opens a window that looks the book up and adds it', async ({
  page,
  owner,
  library,
  backend,
}) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  backend.catalog.set(
    '9784101010014',
    record('9784101010014', {
      title: '吾輩は猫である',
      publisher: '新潮社',
      authors: [{ name: '夏目漱石', role: '著者' }],
      seriesHints: [{ label: 'openBDのシリーズ・レーベル', value: '新潮文庫' }],
    }),
  )
  await library.add({ ...book(1), title: 'すでにある本' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  const covers = page.getByRole('list', { name: '本の一覧' })
  await expect(covers.getByRole('listitem')).toHaveCount(1)
  await page
    .getByTestId('new-right')
    .getByRole('button', { name: '本を登録' })
    .click()
  const dialog = page.getByRole('dialog', { name: '本を登録' })
  await expect(dialog).toBeVisible()
  const scan = dialog.getByLabel('ISBN・価格コード')
  await expect(scan).toBeFocused()
  await scan.fill('9784101010014')
  await scan.press('Enter')
  await expect(dialog.getByLabel('タイトル', { exact: true })).toHaveValue(
    '吾輩は猫である',
  )
  await expect(dialog.getByLabel('著者名 1')).toHaveValue('夏目漱石')
  await expect(
    dialog.getByLabel('レーベル', { exact: false }).first(),
  ).toHaveValue('新潮文庫')
  await expect(dialog.getByRole('radio', { name: '積読' })).toBeChecked()
  await dialog
    .getByRole('radiogroup', { name: '読書状態' })
    .getByText('読了')
    .click()
  await dialog.getByLabel('しまっている場所').fill('リビングの本棚')
  await dialog.getByLabel('タグ', { exact: true }).fill('猫')
  await dialog.getByRole('button', { name: '追加', exact: true }).click()
  await expect(
    dialog.getByRole('button', { name: 'タグ「猫」を外す' }),
  ).toBeVisible()
  await dialog.getByRole('button', { name: '蔵書に登録' }).click()
  await expect(dialog.getByText('蔵書に登録しました。')).toBeVisible()
  // The window stays for the next book; the list behind has the new one.
  await expect(dialog).toBeVisible()
  await expect(scan).toBeFocused()
  await expect(covers.getByRole('listitem')).toHaveCount(2)
  const saved = (await library.all()).find(
    (item) => item.title === '吾輩は猫である',
  )
  expect(saved).toMatchObject({
    readingStatus: 'finished',
    locationName: 'リビングの本棚',
    label: '新潮文庫',
    tags: ['猫'],
    authors: [{ name: '夏目漱石', role: '著者' }],
  })
  await dialog.getByRole('button', { name: '閉じる' }).click()
  await expect(dialog).toBeHidden()
  expect(pageErrors).toEqual([])
})

test('a form left half filled is there when the window opens again', async ({
  page,
  owner,
  library,
  backend,
}) => {
  backend.catalog.set(
    '9784101010014',
    record('9784101010014', { title: '吾輩は猫である' }),
  )
  await library.add(book(1))
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/new/library')
  // Narrower, 本を登録 is above the covers.
  await page.getByRole('main').getByRole('button', { name: '本を登録' }).click()
  const dialog = page.getByRole('dialog', { name: '本を登録' })
  const scan = dialog.getByLabel('ISBN・価格コード')
  await scan.fill('9784101010014')
  await scan.press('Enter')
  await dialog
    .getByLabel('タイトル', { exact: true })
    .fill('吾輩は猫である（上）')
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('main').getByRole('button', { name: '本を登録' }).click()
  await expect(dialog.getByLabel('タイトル', { exact: true })).toHaveValue(
    '吾輩は猫である（上）',
  )
  // キャンセル empties it.
  await page.waitForTimeout(500)
  await dialog.getByRole('button', { name: 'キャンセル' }).click()
  await expect(dialog.getByLabel('タイトル', { exact: true })).toHaveCount(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})
