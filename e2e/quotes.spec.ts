import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'
import { quotesOf } from './support/quotes'

// The 名言集 quotes, against the real API: kept encrypted with the owner's
// keys before they are sent.

for (const width of [390, 1280]) {
  test(`quotes and dialogues are kept, found, edited and deleted at ${width}px`, async ({
    page,
    owner,
  }) => {
    const quotes = await quotesOf(owner)
    await quotes.add('00000000-0000-4000-8000-000000000001', {
      lines: [{ speaker: 'セネカ', text: '前からある名言' }],
      source: { title: '', author: '', url: '', bookId: null },
      where: '',
    })
    await page.goto('/old')
    await page
      .getByRole('navigation', { name: 'メインナビゲーション' })
      .getByRole('link', { name: '名言集' })
      .click()
    await expect(page).toHaveURL(/\/old\/quotes$/)
    await owner.unlock(page)
    await page.setViewportSize({ width, height: 800 })
    await expect(page.getByText('前からある名言')).toBeVisible()

    await page.getByRole('button', { name: '名言を記録する' }).click()
    const dialog = page.getByRole('dialog', { name: '名言を記録' })
    const save = dialog.getByRole('button', { name: '保存する' })
    await expect(save).toBeDisabled()
    await dialog.getByLabel('人物').fill('A')
    await dialog.getByLabel('言葉', { exact: true }).fill('なぜ書くの？')
    await dialog.getByRole('button', { name: '発言を足す' }).click()
    const second = dialog.getByRole('group', { name: '2行目' })
    await second.getByLabel('人物').fill('B')
    await second.getByLabel('言葉', { exact: true }).fill('忘れるから。')
    await dialog.getByLabel('題名').fill('ある対談')
    for (const url of ['example.com/talk', 'https://']) {
      await dialog.getByLabel('URL').fill(url)
      await expect(dialog.getByLabel('URL')).toHaveAccessibleDescription(
        'http:// か https:// で始まる、正しい URL を入力してください。',
      )
      await expect(save).toBeDisabled()
    }
    await dialog.getByLabel('URL').fill('https://example.com/talk')
    await expect(save).toBeEnabled()
    await dialog.getByLabel('場所').fill('12:34')
    await save.click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('記録しました。')).toBeVisible()
    const [kept] = await quotes.list()
    expect(kept).toMatchObject({
      lines: [
        { speaker: 'A', text: 'なぜ書くの？' },
        { speaker: 'B', text: '忘れるから。' },
      ],
      source: { title: 'ある対談', url: 'https://example.com/talk' },
      where: '12:34',
    })

    await page.getByLabel('絞り込み').fill('忘れる')
    const list = page.getByRole('region', { name: '記録した名言' })
    await expect(list.getByRole('article')).toHaveCount(1)
    await expect(list.getByRole('link', { name: '開く' })).toHaveAttribute(
      'href',
      'https://example.com/talk',
    )
    await list.getByRole('button', { name: '「なぜ書くの？」を編集' }).click()
    const edit = page.getByRole('dialog', { name: '名言を編集' })
    await edit.getByRole('button', { name: '1行目を消す' }).click()
    await edit.getByRole('button', { name: '保存する' }).click()
    await expect(edit).toBeHidden()
    await expect(list.getByRole('blockquote')).toHaveText('忘れるから。')
    expect((await quotes.list())[0].lines).toEqual([
      { speaker: 'B', text: '忘れるから。' },
    ])

    await list.getByRole('button', { name: '「忘れるから。」を削除' }).click()
    await page.getByRole('button', { name: '削除する' }).click()
    await expect(page.getByText('当てはまる名言はありません。')).toBeVisible()
    expect(await quotes.list()).toHaveLength(1)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}

test('a quote from a book of the library links back to it', async ({
  page,
  owner,
  library,
}) => {
  const book = await library.add({
    isbn: isbn('978410101002'),
    title: '人生の短さについて',
    authors: [{ name: 'セネカ', role: '著者' }],
  })
  await owner.enter(page, '/old/quotes')
  await page.getByRole('button', { name: '名言を記録する' }).click()
  const dialog = page.getByRole('dialog', { name: '名言を記録' })
  await dialog
    .getByLabel('言葉', { exact: true })
    .fill('人生は短いのではない。')
  await dialog.getByLabel('蔵書から選ぶ').fill('短さ')
  await dialog
    .getByRole('button', { name: '「人生の短さについて」を選ぶ' })
    .click()
  await expect(
    dialog.getByText('蔵書の「人生の短さについて」から'),
  ).toBeVisible()
  await expect(dialog.getByLabel('著者・作者')).toHaveValue('セネカ')
  await dialog.getByLabel('場所').fill('p.12')
  await dialog.getByRole('button', { name: '保存する' }).click()
  await expect(dialog).toBeHidden()
  const [quote] = await (await quotesOf(owner)).list()
  expect(quote.source).toEqual({
    title: '人生の短さについて',
    author: 'セネカ',
    url: '',
    bookId: book.id,
  })
  await page.getByRole('link', { name: '蔵書で見る' }).click()
  await expect(page).toHaveURL(new RegExp(`/library/${book.id}$`))
})
