import { expect, test } from './support/fixtures'

// 日用品 in the new UI (試作), against the real API.

test('日用品: registers an item in a window, edits it, uses it up and deletes it', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/items')
  const main = page.getByRole('main')
  await expect(main.getByText('該当する品目はありません。')).toBeVisible()

  // Registered in a window; a name is needed.
  await main.getByRole('button', { name: '品目を登録' }).click()
  const adding = page.getByRole('dialog', { name: '品目を登録' })
  await adding.getByRole('button', { name: '保存する' }).click()
  await expect(adding).toBeVisible()
  await adding.getByLabel('品名').fill('歯ブラシ')
  await adding.getByLabel('分類（任意）').fill('洗面')
  await adding.getByLabel('使用開始日時（任意）').fill('2026-12-01T08:00')
  await adding.getByLabel('使用日数（任意）').fill('30')
  await adding.getByRole('button', { name: '保存する' }).click()
  await expect(adding).toHaveCount(0)
  await expect(main.getByText('登録しました。')).toBeVisible()
  const list = main.getByRole('list', { name: '品目の一覧' })
  const brush = list.getByRole('listitem', { name: '歯ブラシ' })
  await expect(brush).toContainText('洗面')
  await expect(brush).toContainText('30日使う')

  // Edited in the same window, filled in.
  await brush.getByRole('button', { name: '編集' }).click()
  const editing = page.getByRole('dialog', { name: '品目を編集' })
  await expect(editing.getByLabel('品名')).toHaveValue('歯ブラシ')
  await editing.getByLabel('メモ（任意）').fill('やわらかめ')
  await editing.getByRole('button', { name: '保存する' }).click()
  await expect(editing).toHaveCount(0)
  await expect(brush).toContainText('やわらかめ')

  // Used up: it leaves 使用中 and shows under 使い切り.
  await brush.getByRole('button', { name: '使い切った' }).click()
  await expect(main.getByText('使い切りにしました。')).toBeVisible()
  await expect(list).toHaveCount(0)
  await main
    .getByRole('radiogroup', { name: '表示' })
    .getByText('使い切り', { exact: true })
    .click()
  await expect(brush).toBeVisible()
  await expect(brush.getByRole('button', { name: '使い切った' })).toHaveCount(0)

  // Deleted after asking.
  await brush.getByRole('button', { name: '削除' }).click()
  const asking = page.getByRole('dialog', {
    name: '「歯ブラシ」を削除しますか？',
  })
  await asking.getByRole('button', { name: '削除する' }).click()
  await expect(asking).toHaveCount(0)
  await expect(main.getByText('削除しました。')).toBeVisible()
  await expect(main.getByText('該当する品目はありません。')).toBeVisible()
})
