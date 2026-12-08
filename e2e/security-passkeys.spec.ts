import type { Page, Route } from '@playwright/test'
import { expect, test } from './support/fixtures'
import type { Owner } from './support/owner'

// The passkeys on the security page: renamed and deleted in windows that
// close from 閉じる, Esc or outside, and say there why a change failed.
// The passkey endpoints are answered here; the rest is the real API.

interface Passkey {
  id: string
  name: string
}

async function mockPasskeys(page: Page, passkeys: Passkey[]) {
  const server = { passkeys, failNext: false, calls: [] as string[] }
  const refuse = (route: Route) =>
    route.fulfill({ status: 500, json: { message: 'failed' } })
  await page.route('**/api/auth/passkey/list-user-passkeys*', (route) =>
    route.fulfill({
      json: server.passkeys.map((passkey) => ({
        ...passkey,
        userId: 'owner',
        createdAt: '2026-12-01T00:00:00.000Z',
      })),
    }),
  )
  await page.route('**/api/auth/passkey/update-passkey', (route) => {
    const { id, name } = route.request().postDataJSON() as Passkey
    server.calls.push(`update ${id} ${name}`)
    if (server.failNext) {
      server.failNext = false
      return refuse(route)
    }
    server.passkeys = server.passkeys.map((p) =>
      p.id === id ? { ...p, name } : p,
    )
    const passkey = server.passkeys.find((p) => p.id === id)
    return route.fulfill({ json: { passkey } })
  })
  await page.route('**/api/auth/passkey/delete-passkey', (route) => {
    const { id } = route.request().postDataJSON() as { id: string }
    server.calls.push(`delete ${id}`)
    if (server.failNext) {
      server.failNext = false
      return refuse(route)
    }
    server.passkeys = server.passkeys.filter((p) => p.id !== id)
    return route.fulfill({ json: { status: true } })
  })
  return server
}

async function openSecurity(page: Page, owner: Owner) {
  await owner.enter(page, '/library')
  await expect(page.getByRole('heading', { name: '蔵書' })).toBeVisible()
  await page.goto('/settings/security')
  await expect(
    page.getByRole('heading', { name: 'セキュリティ' }),
  ).toBeVisible()
}

test('renames a passkey in its own window', async ({ page, owner }) => {
  const server = await mockPasskeys(page, [{ id: 'pk1', name: '自宅PC' }])
  await openSecurity(page, owner)

  const rename = page.getByRole('button', { name: '自宅PCの名前を変更' })
  const naming = page.getByRole('dialog', { name: 'Passkey の名前' })
  await rename.click()
  await expect(naming.getByLabel('名前')).toHaveValue('自宅PC')
  // Esc closes it and changes nothing.
  await page.keyboard.press('Escape')
  await expect(naming).toBeHidden()
  expect(server.calls).toEqual([])

  // A name that cannot be saved says so in the window, which stays open.
  await rename.click()
  await naming.getByLabel('名前').fill('仕事用のMac')
  server.failNext = true
  await naming.getByRole('button', { name: '名前を保存' }).click()
  await expect(naming.getByRole('alert')).toHaveText(
    '名前を保存できませんでした。Passkey 自体は登録済みです。',
  )
  await naming.getByRole('button', { name: '名前を保存' }).click()
  await expect(naming).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('名前を変更しました。')
  await expect(page.getByText('仕事用のMac')).toBeVisible()
})

test('deletes a passkey after asking', async ({ page, owner }) => {
  const server = await mockPasskeys(page, [
    { id: 'pk1', name: '自宅PC' },
    { id: 'pk2', name: 'iPhone' },
  ])
  await openSecurity(page, owner)

  const confirm = page.getByRole('dialog', { name: 'Passkey を削除しますか？' })
  await page.getByRole('button', { name: 'iPhoneを削除' }).click()
  await expect(confirm).toContainText('「iPhone」を削除すると')
  await confirm.getByRole('button', { name: '閉じる' }).click()
  await expect(confirm).toBeHidden()
  expect(server.calls).toEqual([])

  // A refused delete says so in the window.
  await page.getByRole('button', { name: 'iPhoneを削除' }).click()
  server.failNext = true
  await confirm.getByRole('button', { name: '削除する' }).click()
  await expect(confirm.getByRole('alert')).toHaveText(
    'Passkey を削除できませんでした。',
  )
  await confirm.getByRole('button', { name: '削除する' }).click()
  await expect(confirm).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('Passkey を削除しました。')
  await expect(page.getByText('iPhone')).toBeHidden()
  await expect(page.getByText('自宅PC')).toBeVisible()
  expect(server.calls).toEqual(['delete pk2', 'delete pk2'])
})
