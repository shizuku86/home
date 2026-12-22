import type { Locator, Page } from '@playwright/test'

import { expect, test } from './support/fixtures'
import { monologueOf } from './support/monologue'

// The ひとりごと tab of the new profile (試作) and its threads, against the
// real API: posts and answers are encrypted with the owner's keys.

// A 1×1 PNG.
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

/** Chooses an item of a post's ⋯ (not taken at once after opening). */
async function choose(page: Page, post: Locator, name: string) {
  await post.getByRole('button', { name: /の投稿のメニュー$/ }).click()
  await page.waitForTimeout(450)
  await page.getByRole('menuitem', { name, exact: true }).click()
}

for (const width of [390, 1280]) {
  test(`posts are written, answered, edited and deleted at ${width}px`, async ({
    page,
    owner,
  }) => {
    const monologue = await monologueOf(owner)
    await monologue.post({ text: '前からある投稿' })
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/new/profile')
    const posts = page.getByRole('region', { name: 'これまでの投稿' })
    await expect(posts.getByRole('article')).toHaveCount(1)
    await expect(posts.getByText('前からある投稿')).toBeVisible()

    // Nothing is written on the profile: only the posts are there.
    await expect(page.getByLabel('投稿する内容')).toHaveCount(0)

    // Writing, at the top of the home.
    await page.goto('/new')
    const send = page.getByRole('button', { name: '投稿する', exact: true })
    await expect(send).toBeDisabled()
    await page.getByLabel('投稿する内容').fill('今日は早く寝る\n明日も書く')
    await send.click()
    await expect(page.getByLabel('投稿する内容')).toHaveValue('')
    await page.getByRole('link', { name: 'プロフィールで見る' }).click()
    await expect(posts.getByRole('article').first()).toContainText(
      '今日は早く寝る',
    )

    // Answering from the list, in a window over the page.
    const first = posts.getByRole('article').first()
    await first.getByRole('button', { name: /の投稿に返信$/ }).click()
    const reply = page.getByRole('dialog', { name: '返信する' })
    await expect(
      reply.getByRole('region', { name: '返信先の投稿' }),
    ).toContainText('今日は早く寝る')
    await reply.getByLabel('返信する内容').fill('やっぱり本を読む')
    await reply.getByRole('button', { name: '返信する' }).click()
    await expect(reply).toBeHidden()
    // The answer hangs under its post: the list keeps two, with a count.
    await expect(posts.getByRole('article')).toHaveCount(2)
    await expect(
      first.getByRole('button', { name: /の投稿に返信（返信1件）$/ }),
    ).toBeVisible()
    let stored = await monologue.list()
    expect(stored[0]).toMatchObject({
      text: 'やっぱり本を読む',
      replyTo: stored[1].id,
    })

    // Pressing the post opens its thread.
    await first.getByText('明日も書く').click()
    await expect(page).toHaveURL(/\/new\/profile\/monologue\/[\w-]+$/)
    const main = page.getByRole('main')
    const answers = main.getByRole('region', { name: '返信' })
    await expect(answers.getByRole('article')).toHaveCount(1)
    await main.getByLabel('返信する内容').fill('おやすみ')
    await main.getByRole('button', { name: '返信する', exact: true }).click()
    await expect(answers.getByRole('article')).toHaveCount(2)
    await expect(answers.getByRole('article').last()).toContainText('おやすみ')

    // An answer's thread shows the post it answers above it.
    await answers.getByRole('article').first().getByRole('link').click()
    await expect(main.getByRole('article').first()).toContainText(
      '今日は早く寝る',
    )
    await expect(main.getByRole('article').nth(1)).toContainText(
      'やっぱり本を読む',
    )

    // Editing, in a window.
    await choose(page, main.getByRole('article').nth(1), '編集')
    const edit = page.getByRole('dialog', { name: '投稿を編集' })
    await edit.getByLabel('投稿の内容').fill('やっぱり寝る')
    await edit.getByRole('button', { name: '保存', exact: true }).click()
    await expect(edit).toBeHidden()
    await expect(main.getByText('やっぱり寝る')).toBeVisible()

    // What it was before is a press away, and in the menu.
    const answer = main.getByRole('article').nth(1)
    await answer
      .getByRole('button', { name: /編集の履歴を見る（1回）$/ })
      .click()
    const history = page.getByRole('dialog', { name: '編集の履歴' })
    await expect(history.getByRole('listitem')).toHaveText([
      /いまの内容やっぱり寝る$/,
      /最初の内容やっぱり本を読む$/,
    ])
    await page.waitForTimeout(450)
    await history.getByRole('button', { name: '閉じる' }).click()
    await expect(history).toBeHidden()
    await choose(page, answer, '編集の履歴')
    await expect(history).toBeVisible()
    await page.waitForTimeout(450)
    await page.keyboard.press('Escape')
    await expect(history).toBeHidden()

    // Deleting the first post leaves its answers, marked as such.
    // On a phone the frame has no ←: the browser's back goes there.
    if (width < 640) await page.goto('/new/profile')
    else await page.getByRole('link', { name: 'プロフィールに戻る' }).click()
    await expect(page).toHaveURL(/\/new\/profile$/)
    await choose(page, posts.getByRole('article').first(), '削除')
    await page.getByRole('button', { name: '削除する' }).click()
    await expect(posts.getByText('明日も書く')).toHaveCount(0)
    await expect(posts.getByText('削除された投稿への返信')).toHaveCount(2)
    stored = await monologue.list()
    expect(stored.map((p) => p.text)).toEqual([
      'おやすみ',
      'やっぱり寝る',
      '前からある投稿',
    ])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}

test('a post of photos, chosen and taken out before it is sent', async ({
  page,
  owner,
  backend,
}) => {
  await owner.enter(page, '/new')
  const add = page.getByLabel(/^写真を追加/)
  await add.setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: pixel },
    { name: 'b.png', mimeType: 'image/png', buffer: pixel },
  ])
  const chosen = page.getByRole('list', { name: '選んだ写真' })
  await expect(chosen.getByRole('img')).toHaveCount(2)
  await expect(add).toHaveAccessibleName('写真を追加（あと4枚）')
  await chosen.getByRole('button', { name: '写真2を外す' }).click()
  await expect(chosen.getByRole('img')).toHaveCount(1)
  await page.getByRole('button', { name: '投稿する', exact: true }).click()
  await expect(chosen).toHaveCount(0)
  await page.getByRole('link', { name: 'プロフィールで見る' }).click()
  await expect(page.getByRole('img', { name: /の投稿の写真1$/ })).toBeVisible()
  expect(backend.media.objects.size).toBe(1)
  const [post] = await (await monologueOf(owner)).list()
  expect(post.photos).toHaveLength(1)
})

test('a thread that is not there says so', async ({ page, owner }) => {
  await owner.enter(page, '/new/profile/monologue/nope')
  await expect(page.getByText('この投稿は見つかりません。')).toBeVisible()
  await page.getByRole('link', { name: 'プロフィールのひとりごとへ' }).click()
  await expect(page).toHaveURL(/\/new\/profile$/)
})

test('posts are liked and bookmarked, and listed on their tabs', async ({
  page,
  owner,
}) => {
  const monologue = await monologueOf(owner)
  await monologue.post({ text: '一つめ' })
  await monologue.post({ text: '二つめ' })
  await owner.enter(page, '/new/profile')
  const article = (text: string) =>
    page.getByRole('main').getByRole('article').filter({ hasText: text })
  const like = (text: string) =>
    article(text).getByRole('checkbox', { name: /の投稿にいいね$/ })
  // A double press counts as one; two posts in a row are both kept.
  await like('一つめ').dblclick()
  await like('二つめ').click()
  await expect(like('一つめ')).toBeChecked()
  await expect(like('二つめ')).toBeChecked()
  await article('一つめ')
    .getByRole('checkbox', { name: /の投稿をブックマーク$/ })
    .click()
  await expect
    .poll(async () => (await monologue.list()).map((p) => Object.keys(p.marks)))
    .toEqual([['liked'], ['liked', 'bookmarked']])

  const tabs = page.getByRole('navigation', { name: 'プロフィールの中身' })
  await tabs.getByRole('link', { name: 'ブックマーク' }).click()
  await expect(page).toHaveURL(/\?tab=bookmarked$/)
  await expect(
    page
      .getByRole('region', { name: 'ブックマークした投稿' })
      .getByRole('article'),
  ).toHaveCount(1)
  await tabs.getByRole('link', { name: 'いいね' }).click()
  const liked = page.getByRole('region', { name: 'いいねした投稿' })
  await expect(liked.getByRole('article')).toHaveCount(2)
  // Taken off here, the post stays in place until the tab is left.
  await like('二つめ').click()
  await expect(like('二つめ')).not.toBeChecked()
  await expect(liked.getByRole('article')).toHaveCount(2)
  await expect
    .poll(async () => (await monologue.list()).map((p) => Object.keys(p.marks)))
    .toEqual([[], ['liked', 'bookmarked']])
  await page.reload()
  await expect(liked.getByRole('article')).toHaveCount(1)
})
