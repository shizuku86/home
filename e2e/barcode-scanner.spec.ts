import { expect, test } from './support/fixtures'

// The barcode readers open as the site's modal windows. The browser here
// has no camera, so each says it could not start one; closing is the same.

test('the book barcode reader is a modal window that Esc and 閉じる close', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/old/library')
  await page.getByRole('button', { name: 'カメラで読む' }).click()
  const reader = page.getByRole('dialog', { name: '書籍バーコードを読み取る' })
  await expect(reader).toBeVisible()
  await expect(reader.getByText('カメラを開始できませんでした。')).toBeVisible()
  await expect(
    reader.getByRole('button', { name: '価格コードなしで進む' }),
  ).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(reader).toBeHidden()

  await page.getByRole('button', { name: 'カメラで読む' }).click()
  await expect(reader).toBeVisible()
  await reader.getByRole('button', { name: '閉じる' }).click()
  await expect(reader).toBeHidden()
})

test('the magazine barcode reader is a modal window too', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/old/library/magazines')
  await page.getByRole('button', { name: 'カメラで読む' }).click()
  const reader = page.getByRole('dialog', {
    name: '雑誌のバーコードを読み取る',
  })
  await expect(reader).toBeVisible()
  await expect(reader.getByText('カメラを開始できませんでした。')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(reader).toBeHidden()
})
