import { expect, test } from './support/fixtures'
import { monologueOf } from './support/monologue'

// The ひとりごと posts, against the real API: the posts and their photos
// are encrypted with the owner's keys before they are sent.

// A 1×1 PNG.
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

for (const width of [390, 1280]) {
  test(`posts are written, edited and deleted at ${width}px`, async ({
    page,
    owner,
  }) => {
    const monologue = await monologueOf(owner)
    await monologue.post({ text: '前からある投稿' })
    await page.goto('/old')
    await page
      .getByRole('navigation', { name: 'メインナビゲーション' })
      .getByRole('link', { name: 'ひとりごと' })
      .click()
    await expect(page).toHaveURL(/\/old\/monologue$/)
    await owner.unlock(page)
    await page.setViewportSize({ width, height: 800 })
    await expect(page.getByText('前からある投稿')).toBeVisible()

    const send = page.getByRole('button', { name: '投稿する' })
    await expect(send).toBeDisabled()
    await page.getByLabel('投稿する内容').fill('今日は早く寝る\n明日も書く')
    await send.click()
    await expect(page.getByLabel('投稿する内容')).toHaveValue('')
    const posts = page.getByRole('region', { name: 'これまでの投稿' })
    await expect(posts.getByRole('article').first()).toContainText(
      '今日は早く寝る',
    )
    expect((await monologue.list()).map((p) => p.text)).toEqual([
      '今日は早く寝る\n明日も書く',
      '前からある投稿',
    ])

    await posts
      .getByRole('article')
      .first()
      .getByRole('button', { name: /の投稿を編集$/ })
      .click()
    const dialog = page.getByRole('dialog', { name: '投稿を編集' })
    await dialog.getByLabel('投稿の内容').fill('書き直した')
    await dialog.getByRole('button', { name: '保存', exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('保存しました。')).toBeVisible()
    expect((await monologue.list())[0].text).toBe('書き直した')

    await posts
      .getByRole('article')
      .first()
      .getByRole('button', { name: /の投稿を削除$/ })
      .click()
    await page.getByRole('button', { name: '削除する' }).click()
    await expect(page.getByText('書き直した')).toHaveCount(0)
    expect((await monologue.list()).map((p) => p.text)).toEqual([
      '前からある投稿',
    ])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}

test('a post of photos only, encrypted before it is sent', async ({
  page,
  owner,
  backend,
}) => {
  await owner.enter(page, '/old/monologue')
  await page
    .getByLabel('写真を追加')
    .setInputFiles({ name: 'sky.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.getByRole('img', { name: '追加する写真1' })).toBeVisible()
  await page.getByRole('button', { name: '投稿する' }).click()
  await expect(page.getByRole('img', { name: /の投稿の写真1$/ })).toBeVisible()
  const kept = [...backend.media.objects.values()]
  expect(kept).toHaveLength(1)
  const head = Buffer.from(kept[0].slice(0, 12)).toString('latin1')
  expect(head).not.toMatch(/PNG|RIFF|JFIF|\xff\xd8/)
  const [post] = await (await monologueOf(owner)).list()
  expect(post).toMatchObject({ text: '' })
  expect(post.photos).toHaveLength(1)
})

test('a photo that failed is sent again without a second post', async ({
  page,
  owner,
  backend,
}) => {
  await owner.enter(page, '/old/monologue')
  let uploads = 0
  await page.route('**/api/v1/blobs/*', (route) =>
    route.request().method() === 'PUT' && ++uploads === 1
      ? route.fulfill({ status: 500, json: {} })
      : route.fallback(),
  )
  await page.getByLabel('投稿する内容').fill('海に行った')
  await page
    .getByLabel('写真を追加')
    .setInputFiles({ name: 'sea.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.getByRole('img', { name: '追加する写真1' })).toBeVisible()
  const send = page.getByRole('button', { name: '投稿する' })
  await send.click()
  await expect(page.getByRole('alert')).toContainText('残りを保存します')
  await send.click()
  await expect(page.getByLabel('投稿する内容')).toHaveValue('')
  expect(uploads).toBe(2)
  const posts = await (await monologueOf(owner)).list()
  expect(posts).toHaveLength(1)
  expect(posts[0].photos).toHaveLength(1)
  expect(backend.media.objects.size).toBe(1)
})
