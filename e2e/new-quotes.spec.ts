import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'
import { quotesOf } from './support/quotes'

// 名言集 in the new UI: words kept as if their speakers had posted them,
// against the real API (encrypted with the owner's keys before they are
// sent).

for (const width of [390, 1440]) {
  test(`a quote is posted, a dialogue written in full, edited and deleted at ${width}px`, async ({
    page,
    owner,
  }) => {
    const quotes = await quotesOf(owner)
    await quotes.add('00000000-0000-4000-8000-000000000001', {
      lines: [{ speaker: 'セネカ', text: '前からある名言' }],
      source: {
        title: '人生の短さについて',
        author: '',
        url: '',
        bookId: null,
      },
      where: 'p.12',
    })
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/quotes')
    const kept = page.getByRole('article', { name: '「前からある名言」' })
    await expect(kept).toContainText('セネカ')
    await expect(kept.getByTestId('quote-source')).toContainText(
      '人生の短さについて',
    )

    // One line, posted from the top.
    await page.getByPlaceholder('言った人').fill('ゲーテ')
    await page.getByPlaceholder('心に残った言葉').fill('光あれ')
    await page.getByRole('button', { name: '投稿する' }).click()
    await expect(page.getByText('投稿しました。')).toBeVisible()
    const posted = page.getByRole('article', { name: '「光あれ」' })
    await expect(posted).toContainText('ゲーテ')
    await expect(page.getByPlaceholder('心に残った言葉')).toHaveValue('')
    // The newest first.
    await expect(page.getByRole('article').first()).toHaveAccessibleName(
      '「光あれ」',
    )

    // A dialogue with its source, from the whole form.
    await page.getByPlaceholder('言った人').fill('A')
    await page.getByPlaceholder('心に残った言葉').fill('問い')
    await page.getByRole('button', { name: '出典・会話も書く' }).click()
    const form = page.getByRole('dialog', { name: '名言を投稿' })
    await expect(form.getByLabel('人物').first()).toHaveValue('A')
    await form.getByRole('button', { name: '発言を足す' }).click()
    const second = form.getByRole('listitem', { name: '2行目' })
    await second.getByLabel('人物').fill('B')
    await second.getByLabel('言葉').fill('答え')
    await form.getByLabel('URL').fill('not a url')
    await expect(form.getByRole('alert')).toBeVisible()
    await expect(form.getByRole('button', { name: '投稿する' })).toBeDisabled()
    await form.getByLabel('URL').fill('https://example.com/talk')
    await form.getByRole('button', { name: '投稿する' }).click()
    await expect(form).toHaveCount(0)
    const dialogue = page.getByRole('article', { name: '「問い」' })
    await expect(dialogue).toContainText('答え')
    await expect(dialogue.getByRole('link', { name: '開く' })).toHaveAttribute(
      'href',
      'https://example.com/talk',
    )

    // Edited from ⋯.
    await posted.getByRole('button', { name: '「光あれ」のメニュー' }).click()
    // The menu takes nothing just after it opens.
    await page.waitForTimeout(450)
    await page.getByRole('menuitem', { name: '編集' }).click()
    const edit = page.getByRole('dialog', { name: '名言を編集' })
    await edit.getByLabel('言葉').fill('もっと光を')
    await edit.getByRole('button', { name: '保存する' }).click()
    await expect(edit).toHaveCount(0)
    await expect(
      page.getByRole('article', { name: '「もっと光を」' }),
    ).toBeVisible()

    // Found by its words or its speaker.
    await page.getByRole('searchbox').fill('セネカ')
    await expect(page.getByRole('article')).toHaveCount(1)
    await page.getByRole('searchbox').fill('')

    // Deleted, asked once more.
    await page
      .getByRole('article', { name: '「前からある名言」' })
      .getByRole('button', { name: '「前からある名言」のメニュー' })
      .click()
    await page.waitForTimeout(450)
    await page.getByRole('menuitem', { name: '削除する' }).click()
    await page
      .getByRole('dialog', { name: '「前からある名言」を削除しますか？' })
      .getByRole('button', { name: '削除する' })
      .click()
    await expect(page.getByRole('article')).toHaveCount(2)
    expect((await quotes.list()).map((q) => q.lines[0].text).sort()).toEqual([
      'もっと光を',
      '問い',
    ])
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  })
}

for (const width of [390, 1440]) {
  test(`a book of the library is picked as the source at ${width}px`, async ({
    page,
    owner,
    library,
  }) => {
    const [bookId] = await library.addAll([
      {
        isbn: isbn('978400002001'),
        title: '夜と霧',
        authors: [{ name: 'フランクル', role: '著者' }],
        copies: [{ quantity: 1, acquisitionCondition: 'new' }],
      },
      {
        isbn: isbn('978400002002'),
        title: '別の本',
        authors: [{ name: '別の人', role: '著者' }],
        copies: [{ quantity: 1, acquisitionCondition: 'new' }],
      },
    ])
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/quotes')
    await page
      .getByPlaceholder('心に残った言葉')
      .fill('それでも人生にイエスと言う')
    await page.getByRole('button', { name: '出典・会話も書く' }).click()
    const form = page.getByRole('dialog', { name: '名言を投稿' })
    const search = form.getByLabel('蔵書から選ぶ')
    await search.fill('フランクル')
    await expect(form.getByRole('button', { name: /を選ぶ$/ })).toHaveCount(1)
    await search.fill('まだない本')
    await expect(form.getByText('当てはまる本はありません。')).toBeVisible()
    await search.fill('夜と')
    await form.getByRole('button', { name: '「夜と霧」を選ぶ' }).click()
    // Picked: the title and author are filled in, and it can be undone.
    await expect(form.getByTestId('quote-book')).toContainText(
      '蔵書の「夜と霧」から',
    )
    await expect(form.getByLabel('題名')).toHaveValue('夜と霧')
    await expect(form.getByLabel('著者・作者')).toHaveValue('フランクル')
    await expect(form.getByLabel('蔵書から選ぶ')).toHaveCount(0)
    await form.getByRole('button', { name: '蔵書から外す' }).click()
    await expect(form.getByLabel('蔵書から選ぶ')).toBeVisible()
    await form.getByLabel('蔵書から選ぶ').fill('霧')
    await form.getByRole('button', { name: '「夜と霧」を選ぶ' }).click()
    await form.getByRole('button', { name: '投稿する' }).click()
    await expect(form).toHaveCount(0)
    // Kept with the book: its page opens from the quote.
    const posted = page.getByRole('article', {
      name: '「それでも人生にイエスと言う」',
    })
    await expect(posted.getByTestId('quote-source')).toContainText('夜と霧')
    await expect(
      posted.getByRole('link', { name: '蔵書で見る' }),
    ).toHaveAttribute('href', `/library/${bookId}`)
  })
}

test('名言集 is in the menu', async ({ page, owner }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/')
  const menu = page
    .getByTestId('new-left')
    .getByRole('navigation', { name: 'メニュー' })
  await menu.getByRole('link', { name: '名言集' }).click()
  await expect(page).toHaveURL(/\/quotes$/)
})
