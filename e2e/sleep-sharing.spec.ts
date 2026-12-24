import { expect, test } from './support/fixtures'

// Who sees the sleep records, set on the sleep settings page, against the
// real API: they are private unless chosen, for each account.

test('sleep records are private unless chosen', async ({ page, owner }) => {
  await owner.enter(page, '/old/people/me')
  await expect(page.getByText('睡眠記録は非公開です。')).toBeVisible()
  await page.getByRole('link', { name: '睡眠の設定' }).click()
  await expect(page).toHaveURL(/\/old\/settings\/sleep$/)
  await expect(
    page.getByRole('switch', { name: '睡眠記録をフォロワーに公開する' }),
  ).not.toBeChecked()
})

test('shares the sleep records with an added account only when chosen', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/old/settings/accounts')
  await page.getByRole('button', { name: 'アカウントを追加' }).click()
  const dialog = page.getByRole('dialog', { name: 'アカウントを追加' })
  await dialog.getByLabel('表示名').fill('仕事用')
  await dialog.getByLabel('ID').fill('work_1')
  await dialog.getByRole('button', { name: '追加する' }).click()
  await expect(dialog).toBeHidden()

  await page.goto('/old/settings/sleep')
  const box = page
    .getByRole('group', { name: 'ほかのアカウントのフォロワーにも見せる' })
    .getByRole('checkbox', { name: '仕事用' })
  await expect(box).not.toBeChecked()
  await box.click()
  await expect(page.getByRole('status')).toContainText('見せます')
  await expect(box).toBeChecked()
  // Kept: read again on the next visit.
  await page.reload()
  await expect(box).toBeChecked()
  // Taken away: nothing was shared yet (no follower), so it just goes.
  await box.click()
  await expect(page.getByRole('status')).toContainText('見えなくなりました')
  await expect(box).not.toBeChecked()
})
