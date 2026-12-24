import { expect, test } from './support/fixtures'

// Items (日用品・食品), against the real API: what the page saves is
// encrypted with the owner's keys; the next visit reads it back.

test('items can be created, edited, acknowledged and deleted from the web', async ({
  page,
  owner,
}) => {
  // The keys are opened once; then the page is reached from the menu.
  await owner.enter(page, '/old/items')
  await expect(page.getByText('該当する品目はありません。')).toBeVisible()
  await page.goto('/old')
  await page
    .getByRole('navigation', { name: 'メインナビゲーション' })
    .getByRole('link', { name: '日用品・食品' })
    .click()
  await expect(page.getByText('該当する品目はありません。')).toBeVisible()
  await page.getByRole('button', { name: '品目を登録', exact: true }).click()
  await page.getByLabel('品名', { exact: true }).fill('牛乳')
  await page.getByLabel('使用日数（任意）', { exact: true }).fill('3')
  await page.getByLabel('使用開始日時（任意）').fill('2020-01-01T09:00')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: '牛乳', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: '通知を確認済みにする' }).click()
  await expect(
    page.getByRole('button', { name: '通知を確認済みにする' }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: '編集', exact: true }).click()
  await page.getByLabel('品名', { exact: true }).fill('編集した牛乳')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: '編集した牛乳' }),
  ).toBeVisible()

  // Kept: the next visit reads it from the encrypted records.
  await page.reload()
  await expect(
    page.getByRole('heading', { name: '編集した牛乳' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: '通知を確認済みにする' }),
  ).toHaveCount(0)

  await page.getByRole('button', { name: '削除', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'この品目を削除しますか？' })
    .getByRole('button', { name: '削除する' })
    .click()
  await expect(page.getByText('該当する品目はありません。')).toBeVisible()
  await page.reload()
  await expect(page.getByText('該当する品目はありません。')).toBeVisible()
})

test('items require login', async ({ page, backend }) => {
  expect(backend).toBeDefined()
  await page.goto('/old/items')
  await expect(page.getByRole('link', { name: 'ログインへ' })).toBeVisible()
  await expect(page.getByRole('button', { name: '品目を登録' })).toHaveCount(0)
})
