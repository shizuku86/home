import type { Page, Route } from '@playwright/test'
import { expect, test } from './support/fixtures'
import type { Owner } from './support/owner'

// The passkeys on the security page: named, renamed and deleted in windows
// that close from 閉じる, Esc or outside (never while saving or deleting),
// and say there why a change failed.
// The passkey endpoints are answered here; the rest is the real API.

interface Passkey {
  id: string
  name: string
}

async function mockPasskeys(page: Page, passkeys: Passkey[]) {
  const server = {
    passkeys,
    failNext: false,
    calls: [] as string[],
    /** While set, saves and deletes wait for it before answering. */
    hold: undefined as Promise<void> | undefined,
  }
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
  await page.route('**/api/auth/passkey/generate-register-options*', (route) =>
    route.fulfill({
      json: {
        challenge: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        rp: { id: 'localhost', name: 'test' },
        user: { id: 'b3duZXI', name: 'owner', displayName: 'Owner' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: {
          residentKey: 'required',
          userVerification: 'required',
        },
      },
    }),
  )
  await page.route('**/api/auth/passkey/verify-registration', (route) => {
    server.calls.push('register')
    const passkey = { id: 'pk-new', name: '' }
    server.passkeys = [...server.passkeys, passkey]
    return route.fulfill({
      json: { ...passkey, userId: 'owner', createdAt: '2026-12-08T00:00:00Z' },
    })
  })
  await page.route('**/api/auth/passkey/update-passkey', async (route) => {
    const { id, name } = route.request().postDataJSON() as Passkey
    server.calls.push(`update ${id} ${name}`)
    await server.hold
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
  await page.route('**/api/auth/passkey/delete-passkey', async (route) => {
    const { id } = route.request().postDataJSON() as { id: string }
    server.calls.push(`delete ${id}`)
    await server.hold
    if (server.failNext) {
      server.failNext = false
      return refuse(route)
    }
    server.passkeys = server.passkeys.filter((p) => p.id !== id)
    return route.fulfill({ json: { status: true } })
  })
  return server
}

/** Holds the passkey changes until the returned function is called. */
function hold(server: { hold: Promise<void> | undefined }) {
  let release = () => {}
  server.hold = new Promise<void>((resolve) => (release = resolve))
  return () => {
    server.hold = undefined
    release()
  }
}

/** Chromium's virtual authenticator, which makes passkeys without a prompt. */
async function virtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      ctap2Version: 'ctap2_1',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      hasPrf: true,
      automaticPresenceSimulation: true,
    },
  })
}

async function openSecurity(page: Page, owner: Owner) {
  await owner.enter(page, '/old/library')
  await expect(page.getByRole('heading', { name: '蔵書' })).toBeVisible()
  await page.goto('/old/settings/security')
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
  // While saving, nothing closes it.
  const release = hold(server)
  await naming.getByRole('button', { name: '名前を保存' }).click()
  await expect(naming.getByLabel('名前')).toBeDisabled()
  await page.keyboard.press('Escape')
  await naming.getByRole('button', { name: '閉じる' }).click()
  await expect(naming).toBeVisible()
  release()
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
  // While deleting, nothing closes it.
  const release = hold(server)
  await confirm.getByRole('button', { name: '削除する' }).click()
  await expect(confirm.getByRole('button', { name: '削除中…' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await confirm.getByRole('button', { name: '閉じる' }).click()
  await expect(confirm).toBeVisible()
  release()
  await expect(confirm).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('Passkey を削除しました。')
  await expect(page.getByText('iPhone')).toBeHidden()
  await expect(page.getByText('自宅PC')).toBeVisible()
  expect(server.calls).toEqual(['delete pk2', 'delete pk2'])
})

test('a new passkey keeps its default name when its window is closed', async ({
  page,
  owner,
}) => {
  const server = await mockPasskeys(page, [])
  await virtualAuthenticator(page)
  await openSecurity(page, owner)

  await page.getByRole('button', { name: '追加' }).click()
  const naming = page.getByRole('dialog', { name: 'Passkey の名前' })
  await expect(naming.getByLabel('名前')).toHaveValue('Windows PC')
  // Closed from outside, once the window takes clicks.
  await page.waitForTimeout(500)
  await page.mouse.click(5, 5)
  await expect(naming).toBeHidden()
  await expect(page.getByRole('status')).toHaveText(
    'Passkey を既定の名前で追加しました。',
  )
  expect(server.calls).toEqual(['register'])
})
