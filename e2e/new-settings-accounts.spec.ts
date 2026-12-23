import { expect, test } from './support/fixtures'

// アカウント and 招待 in the new settings (試作), against the real API.

test('アカウント: adds one, changes its ID and who sees it, and deletes it', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/settings/accounts')
  const right = page.getByTestId('new-right')
  const list = right.getByRole('list', { name: 'アカウントの一覧' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('メイン')
  // The main account cannot be deleted.
  await expect(list.getByRole('button', { name: '削除' })).toHaveCount(0)

  // Added in a window; an ID out of the rules cannot be sent.
  await right.getByRole('button', { name: 'アカウントを追加' }).click()
  const adding = page.getByRole('dialog', { name: 'アカウントを追加' })
  await adding.getByLabel('表示名').fill('仕事用')
  const add = adding.getByRole('button', { name: '追加する' })
  for (const bad of ['ab', 'Work', 'a-b']) {
    await adding.getByLabel('ID').fill(bad)
    await expect(add).toBeDisabled()
  }
  await adding.getByLabel('ID').fill('work_1')
  await add.click()
  await expect(adding).toHaveCount(0)
  await expect(right.getByText('アカウントを追加しました。')).toBeVisible()
  const work = list.getByRole('listitem', { name: '仕事用' })
  await expect(work).toContainText('@work_1')

  // Its ID.
  await work.getByRole('button', { name: 'IDを変える' }).click()
  const changing = page.getByRole('dialog', { name: '仕事用 のIDを変える' })
  await expect(changing.getByLabel('ID')).toHaveValue('work_1')
  await expect(
    changing.getByRole('button', { name: '保存する' }),
  ).toBeDisabled()
  await changing.getByLabel('ID').fill('work_2')
  await changing.getByRole('button', { name: '保存する' }).click()
  await expect(changing).toHaveCount(0)
  await expect(work).toContainText('@work_2')

  // Who sees it: chosen in the window, saved only when changed.
  await work.getByRole('button', { name: '公開の設定' }).click()
  const shown = page.getByRole('dialog', { name: '仕事用 の公開の設定' })
  await expect(
    shown.getByRole('radio', { name: '承認したフォロワーだけ' }),
  ).toBeChecked()
  await expect(shown.getByRole('button', { name: '保存する' })).toBeDisabled()
  await shown.getByText('誰でも', { exact: true }).click()
  await shown.getByRole('button', { name: '保存する' }).click()
  await expect(shown).toHaveCount(0)
  await expect(work).toContainText('公開中')

  // Deleted after asking.
  await work.getByRole('button', { name: '削除' }).click()
  const asking = page.getByRole('dialog', { name: '仕事用 を削除しますか？' })
  await expect(asking).toContainText('記録（蔵書や睡眠など）は消えません')
  await asking.getByRole('button', { name: '削除する' }).click()
  await expect(asking).toHaveCount(0)
  await expect(list.getByRole('listitem')).toHaveCount(1)
})

test('招待: a link is made in a window, listed, and taken back after asking', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/new/settings/invites')
  const right = page.getByTestId('new-right')
  await expect(right.getByText('未使用のリンクはありません。')).toBeVisible()

  await right.getByRole('button', { name: '招待リンクを作る' }).click()
  const made = page.getByRole('dialog', { name: '招待リンク' })
  const url = await made.getByTestId('invite-url').textContent()
  expect(url).toMatch(/\/i\/[A-Za-z0-9_-]+$/)
  await made.getByRole('button', { name: 'コピー' }).click()
  await expect(
    made.getByRole('button', { name: 'コピーしました' }),
  ).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)
  await made.getByRole('button', { name: '閉じる' }).click()
  await expect(made).toHaveCount(0)

  const open = right.getByRole('list', { name: '未使用のリンク' })
  await expect(open.getByRole('listitem')).toHaveCount(1)
  await expect(open).toContainText(url ?? '')
  await open.getByRole('button', { name: '取り消す' }).click()
  const asking = page.getByRole('dialog', {
    name: 'この招待リンクを取り消しますか？',
  })
  await asking.getByRole('button', { name: '取り消す' }).click()
  await expect(asking).toHaveCount(0)
  await expect(right.getByText('招待リンクを取り消しました。')).toBeVisible()
  await expect(right.getByText('未使用のリンクはありません。')).toBeVisible()
})
