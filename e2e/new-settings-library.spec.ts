import { expect, test } from './support/fixtures'

// 蔵書・本棚 in the new settings (試作), against the real API: each change
// is saved at once in the vault.

test('蔵書・本棚: how the library opens, and how each account shows its shelf', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/settings/library')
  const right = page.getByTestId('new-right')
  const own = right.getByRole('region', { name: '蔵書の表示' })
  const group = own.getByRole('radiogroup', { name: 'まとめ方' })
  // Nothing kept yet: as the new library opens, each series once.
  await expect(group.getByRole('radio', { name: 'シリーズごと' })).toBeChecked()
  await group.getByText('1冊ずつ', { exact: true }).click()
  await expect(own.getByText('保存しました。')).toBeVisible()
  await own.getByRole('combobox', { name: '並び順' }).selectOption({
    label: '評価が高い順',
  })
  await expect(own.getByText('保存しました。')).toBeVisible()

  const shelf = right
    .getByRole('region', { name: '本棚の見せ方' })
    .getByRole('listitem')
    .first()
  const which = shelf.getByRole('radiogroup', { name: '見せる本' })
  await expect(which.getByRole('radio', { name: 'すべて' })).toBeChecked()
  await which.getByText('評価した本だけ', { exact: true }).click()
  await expect(shelf.getByText('保存しました。')).toBeVisible()
  // How it opens: left to each viewer until the owner decides.
  const opens = shelf.getByRole('radiogroup', { name: '開いたときの表示' })
  await expect(shelf.getByRole('radiogroup', { name: 'まとめ方' })).toBeHidden()
  await opens.getByText('自分で決める', { exact: true }).click()
  const shelfGroup = shelf.getByRole('radiogroup', { name: 'まとめ方' })
  await expect(shelfGroup).toBeVisible()
  await shelfGroup.getByText('シリーズごと', { exact: true }).click()
  await expect(
    shelfGroup.getByRole('radio', { name: 'シリーズごと' }),
  ).toBeChecked()

  // All kept: read again after a reload.
  // The keys stay open on this device across the reload.
  await page.reload()
  await expect(
    right
      .getByRole('region', { name: '蔵書の表示' })
      .getByRole('radio', { name: '1冊ずつ' }),
  ).toBeChecked()
  await expect(
    right.getByRole('region', { name: '蔵書の表示' }).getByRole('combobox', {
      name: '並び順',
    }),
  ).toHaveValue('rating')
  await expect(
    which.getByRole('radio', { name: '評価した本だけ' }),
  ).toBeChecked()
  await expect(opens.getByRole('radio', { name: '自分で決める' })).toBeChecked()
  await expect(
    shelfGroup.getByRole('radio', { name: 'シリーズごと' }),
  ).toBeChecked()
})
