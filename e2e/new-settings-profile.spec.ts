import { expect, test } from './support/fixtures'

// プロフィール in the new settings (試作): Twitter's プロフィールを編集
// window, against the real API.

test('プロフィール: edits the name, the self-introduction and the icon in a window', async ({
  page,
  owner,
}) => {
  // The profile is not sealed: no keys to open.
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/new/settings/profile')
  const right = page.getByTestId('new-right')
  await expect(right.getByText('自己紹介はまだありません。')).toBeVisible()
  await right.getByRole('button', { name: 'プロフィールを編集' }).click()
  const editing = page.getByRole('dialog', { name: 'プロフィールを編集' })
  const save = editing.getByRole('button', { name: '保存する' })
  const name = editing.getByLabel('名前')
  await expect(name).not.toHaveValue('')
  // Nothing to save until something changes; never without a name.
  await expect(save).toBeDisabled()
  await name.fill('  ')
  await expect(editing.getByText('名前を入れてください。')).toBeVisible()
  await expect(save).toBeDisabled()

  // Counted in characters as the server does: 30 emoji fit in 40.
  await name.fill('📚'.repeat(30))
  await expect(name).toHaveValue('📚'.repeat(30))
  await expect(editing.getByText('30/40')).toBeVisible()
  await expect(save).toBeEnabled()

  await name.fill('しずく')
  await editing.getByLabel('自己紹介').fill('SFが好き。')
  // A photo becomes a square icon, shown at once and sent with 保存する.
  const photo = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 600
    canvas.getContext('2d')!.fillRect(0, 0, 900, 600)
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/png'),
    )
    return [...new Uint8Array(await blob.arrayBuffer())]
  })
  await editing.locator('input[type=file]').setInputFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(photo),
  })
  await expect(
    editing.getByRole('button', { name: 'アイコンの画像を変える' }),
  ).toBeVisible()
  await save.click()
  await expect(editing).toHaveCount(0)
  await expect(right.getByText('プロフィールを保存しました。')).toBeVisible()
  await expect(right.getByText('しずく', { exact: true })).toBeVisible()
  await expect(right.getByText('SFが好き。')).toBeVisible()

  // Reopened, it holds what was saved; the icon is taken off.
  await right.getByRole('button', { name: 'プロフィールを編集' }).click()
  await expect(name).toHaveValue('しずく')
  await expect(editing.getByLabel('自己紹介')).toHaveValue('SFが好き。')
  await editing.getByRole('button', { name: 'アイコンを外す' }).click()
  await expect(
    editing.getByRole('button', { name: 'アイコンの画像を選ぶ' }),
  ).toBeVisible()
  await save.click()
  await expect(editing).toHaveCount(0)

  // Esc closes it without saving.
  await right.getByRole('button', { name: 'プロフィールを編集' }).click()
  await expect(
    editing.getByRole('button', { name: 'アイコンの画像を選ぶ' }),
  ).toBeVisible()
  await name.fill('別の名前')
  await page.keyboard.press('Escape')
  await expect(editing).toHaveCount(0)
  await expect(right.getByText('しずく', { exact: true })).toBeVisible()
})

test('アカウント: プロフィール edits that account in the same window', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/settings/accounts')
  const right = page.getByTestId('new-right')
  const list = right.getByRole('list', { name: 'アカウントの一覧' })
  const main = list.getByRole('listitem').first()
  await main.getByRole('button', { name: 'プロフィール' }).click()
  const editing = page.getByRole('dialog', { name: 'プロフィールを編集' })
  await editing.getByLabel('名前').fill('本の人')
  await editing.getByRole('button', { name: '保存する' }).click()
  await expect(editing).toHaveCount(0)
  await expect(list.getByRole('listitem', { name: '本の人' })).toBeVisible()
})
