import { expect, test } from '@playwright/test'
import type { Browser, BrowserContext, Page } from '@playwright/test'

// Invites and verification links (docs/e2ee-design.md 4.1, 4.2) with real
// libsodium in two browsers, the inviter's and the invited person's,
// against one mocked API that stores what it is sent and relays it, like
// the real one. Some tests make it misbehave the way a compromised server
// could, and expect the browsers to notice.

const masterPassword = 'correct horse battery staple'

type Wire = {
  keyVersion: string
  signingPublicKey: string
  receivingPublicKey: string
  createdAt: string
  signature: string
  bundles: { kind: number; revision?: string }[]
  vault: { version: string; nonce: string; ciphertext: string }
}
type Invite = {
  id: string
  kind: number
  inviter: string
  code: string
  usedBy?: string
  proof?: { keyVersion: string; proof: string }
  failedAttempts: number
}

function fakeServer() {
  return {
    names: { owner: 'Owner', friend: 'Friend', member: 'Member' } as Record<
      string,
      string
    >,
    accounts: {} as Partial<Record<string, Wire>>,
    invites: new Map<string, Invite>(),
    /** Hand out this user's keys in place of the real inviter's. */
    swapInviterWith: undefined as string | undefined,
    /** Hand out this user's receiving key in place of the invitee's. */
    swapInviteeReceivingWith: undefined as string | undefined,
  }
}
type Server = ReturnType<typeof fakeServer>

function publicKey(wire: Wire) {
  return {
    keyVersion: wire.keyVersion,
    signingPublicKey: wire.signingPublicKey,
    receivingPublicKey: wire.receivingPublicKey,
    createdAt: wire.createdAt,
    signature: wire.signature,
  }
}

/** Routes one browser to the fake server, signed in as `session.user`. */
async function connect(
  context: BrowserContext,
  server: Server,
  session: { user?: string },
) {
  await context.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: session.user
        ? {
            user: {
              id: session.user,
              name: server.names[session.user],
              email: `${session.user}@example.invalid`,
            },
            session: {
              id: 's',
              userId: session.user,
              expiresAt: '2099-01-01T00:00:00Z',
            },
          }
        : null,
    }),
  )
  await context.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  // How the keys check the login password (2.5): this server takes any.
  await context.route('**/api/auth/change-password', (route) =>
    route.fulfill({ json: { token: null, user: { id: session.user } } }),
  )
  await context.route('**/api/v1/keys/me', async (route) => {
    const user = session.user!
    if (route.request().method() === 'POST') {
      const wire = route.request().postDataJSON() as Wire
      wire.bundles = wire.bundles.map((b) => ({ ...b, revision: '1' }))
      server.accounts[user] = wire
      return route.fulfill({ status: 201, json: { ok: true } })
    }
    return route.fulfill({ json: { account: server.accounts[user] ?? null } })
  })
  await context.route('**/api/v1/keys/me/vault', async (route) => {
    const user = session.user!
    const body = route.request().postDataJSON() as {
      expectedVersion: string
      vault: Wire['vault']
    }
    const account = server.accounts[user]
    if (account.vault.version !== body.expectedVersion)
      return route.fulfill({ status: 409, json: { error: 'changed' } })
    account.vault = body.vault
    return route.fulfill({ json: { ok: true } })
  })
  await context.route(/\/api\/v1\/invites(\/.*)?$/, async (route) => {
    const request = route.request()
    const user = session.user
    const path = new URL(request.url()).pathname.replace('/api/v1/invites', '')
    const method = request.method()
    if (method === 'POST' && path === '') {
      const { id, kind } = request.postDataJSON() as Invite
      if (kind === 1 && user !== 'owner')
        return route.fulfill({ status: 403, json: { error: 'no' } })
      const code = String(10_000_000 + server.invites.size)
      server.invites.set(id, {
        id,
        kind,
        inviter: user!,
        code,
        failedAttempts: 0,
      })
      return route.fulfill({
        status: 201,
        json: { code, expiresAt: Date.now() + 7 * 86_400_000 },
      })
    }
    if (method === 'GET' && path === '') {
      const invites = [...server.invites.values()]
        .filter((invite) => invite.inviter === user)
        .map((invite) => {
          const key = invite.usedBy && server.accounts[invite.usedBy]
          const swapped = server.swapInviteeReceivingWith
          return {
            id: invite.id,
            kind: invite.kind,
            createdAt: 0,
            expiresAt: Date.now() + 86_400_000,
            usedAt: invite.usedBy ? 1 : null,
            failedAttempts: invite.failedAttempts,
            invitee: invite.usedBy
              ? { id: invite.usedBy, name: server.names[invite.usedBy] }
              : null,
            proof:
              invite.proof && key
                ? {
                    proof: invite.proof.proof,
                    key: {
                      ...publicKey(key),
                      ...(swapped
                        ? {
                            receivingPublicKey:
                              server.accounts[swapped].receivingPublicKey,
                          }
                        : {}),
                    },
                  }
                : null,
          }
        })
      return route.fulfill({ json: { invites } })
    }
    const [, id, action] = path.split('/')
    const invite = server.invites.get(id)
    if (method === 'DELETE') {
      server.invites.delete(id)
      return route.fulfill({ json: { ok: true } })
    }
    if (!invite) return route.fulfill({ status: 410, json: { error: 'gone' } })
    const code = (request.postDataJSON() as { code?: string } | null)?.code
    if (action === 'redeem' || action === 'claim') {
      if (invite.usedBy || invite.kind !== (action === 'redeem' ? 1 : 2))
        return route.fulfill({ status: 410, json: { error: 'gone' } })
      if (code?.replace('-', '') !== invite.code) {
        invite.failedAttempts++
        return route.fulfill({ status: 403, json: { error: 'wrong' } })
      }
      if (action === 'redeem') {
        invite.usedBy = 'friend'
        session.user = 'friend'
        return route.fulfill({ status: 201, json: { userId: 'friend' } })
      }
      invite.usedBy = user
      return route.fulfill({ json: { ok: true } })
    }
    if (invite.usedBy !== user)
      return route.fulfill({ status: 410, json: { error: 'gone' } })
    if (action === 'inviter') {
      const shown = server.swapInviterWith ?? invite.inviter
      return route.fulfill({
        json: {
          kind: invite.kind,
          inviter: { id: shown, name: server.names[shown] },
          key: server.accounts[shown]
            ? publicKey(server.accounts[shown])
            : null,
          proofSent: !!invite.proof,
        },
      })
    }
    if (action === 'proof') {
      if (invite.proof)
        return route.fulfill({ status: 409, json: { error: 'sent' } })
      invite.proof = request.postDataJSON() as Invite['proof']
      return route.fulfill({ json: { ok: true } })
    }
    return route.fulfill({ status: 404, json: { error: 'none' } })
  })
}

/**
 * Creates the keys and confirms the recovery key. Right after signing up
 * the page asks for nothing; otherwise for the login password.
 */
async function createKeysHere(page: Page) {
  const field = page.getByLabel('ログインのパスワード', { exact: true })
  await expect(page.getByTestId('recovery-key').or(field)).toBeVisible()
  if (await field.isVisible()) {
    await field.fill(masterPassword)
    await page.getByRole('button', { name: '始める' }).click()
  }
  const recoveryKey = (await page.getByTestId('recovery-key').textContent())!
  const label = await page
    .getByText(/番目の4文字を入力してください/)
    .textContent()
  const position = Number(/(\d+)番目/.exec(label!)![1])
  await page
    .getByLabel(/番目の4文字を入力してください/)
    .fill(recoveryKey.split('-')[position - 1])
  await page.getByRole('button', { name: '保存して始める' }).click()
}

async function signedInWithKeys(
  browser: Browser,
  server: Server,
  user: string,
) {
  const context = await browser.newContext()
  const session = { user }
  await connect(context, server, session)
  const page = await context.newPage()
  await page.goto('/settings/contacts')
  await createKeysHere(page)
  await expect(
    page.getByRole('heading', { name: '確認した相手' }),
  ).toBeVisible()
  return { page, session }
}

async function makeInvite(page: Page, button: string) {
  await page.getByRole('button', { name: button }).click()
  const url = (await page.getByTestId('invite-url').textContent())!
  const code = (await page.getByTestId('invite-code').textContent())!
  expect(code).toMatch(/^\d{4}-\d{4}$/)
  return { url, code, path: new URL(url).pathname + new URL(url).hash }
}

test('an invite creates an account and verifies both people to each other', async ({
  browser,
}) => {
  const server = fakeServer()
  const owner = await signedInWithKeys(browser, server, 'owner')
  const invite = await makeInvite(owner.page, '新しいアカウントに招待する')

  const friendContext = await browser.newContext()
  const friendSession: { user?: string } = {}
  await connect(friendContext, server, friendSession)
  const friend = await friendContext.newPage()
  const signupPasswords: string[] = []
  friend.on('request', (request) => {
    if (request.url().endsWith('/redeem') && request.method() === 'POST')
      signupPasswords.push(
        (request.postDataJSON() as { password: string }).password,
      )
  })
  await friend.goto(invite.path)
  // The secret is taken out of the address bar and history at once.
  await expect(friend).toHaveURL(/\/invite\/[0-9a-f-]+$/)
  await friend.getByLabel('本人確認コード').fill('0000-0000')
  await friend.getByLabel('表示名').fill('Friend')
  await friend.getByLabel('メールアドレス').fill('friend@example.invalid')
  await friend
    .getByLabel('ログインのパスワード（12文字以上）')
    .fill('a long enough password')
  await friend.getByRole('button', { name: 'アカウントを作る' }).click()
  await expect(friend.getByRole('alert')).toContainText(
    '本人確認コードが違います',
  )

  await friend.getByLabel('本人確認コード').fill(invite.code)
  await friend.getByRole('button', { name: 'アカウントを作る' }).click()
  await expect(
    friend.getByText('続けて、データを暗号化する準備をします。'),
  ).toBeVisible()
  await createKeysHere(friend)
  await expect(
    friend.getByRole('heading', { name: 'Ownerさんを確認しました' }),
  ).toBeVisible()
  // Signing up asked for no second password: the login password's derived
  // value was sent, never the password itself.
  expect(signupPasswords).toHaveLength(2)
  for (const sent of signupPasswords) expect(sent).toMatch(/^[\w-]{43}$/)
  const number = (await friend.getByTestId('safety-number').textContent())!
  expect(number).toMatch(/^(\d{5} ){11}\d{5}$/)

  // The owner's browser checks the proof the next time it looks.
  // Kept on this device: it opens without asking.
  await owner.page.reload()
  const contacts = owner.page.getByTestId('contacts')
  await expect(contacts).toContainText('Friend')
  await expect(contacts).toContainText('あなたが招待')
  await expect(contacts).toContainText(number)
  // Finished invites leave the server.
  expect(server.invites.size).toBe(0)

  // The friend's contacts list shows the owner, with the same number.
  await friend.getByRole('link', { name: '確認した相手の一覧へ' }).click()
  await expect(friend.getByTestId('contacts')).toContainText('Owner')
  await expect(friend.getByTestId('contacts')).toContainText(number)
})

test('the invited person stops when the server hands out other keys for the inviter', async ({
  browser,
}) => {
  const server = fakeServer()
  const owner = await signedInWithKeys(browser, server, 'owner')
  await signedInWithKeys(browser, server, 'member')
  const invite = await makeInvite(owner.page, '新しいアカウントに招待する')
  server.swapInviterWith = 'member'

  const context = await browser.newContext()
  await connect(context, server, {})
  const friend = await context.newPage()
  await friend.goto(invite.path)
  await friend.getByLabel('本人確認コード').fill(invite.code)
  await friend.getByLabel('表示名').fill('Friend')
  await friend.getByLabel('メールアドレス').fill('friend@example.invalid')
  await friend
    .getByLabel('ログインのパスワード（12文字以上）')
    .fill('a long enough password')
  await friend.getByRole('button', { name: 'アカウントを作る' }).click()
  await createKeysHere(friend)
  await expect(friend.getByRole('alert')).toContainText(
    '相手の鍵がリンクと一致しません',
  )
  // Nothing was sent to the inviter.
  expect([...server.invites.values()][0].proof).toBeUndefined()
})

test('a verification link between two accounts, and a swapped key caught by the inviter', async ({
  browser,
}) => {
  const server = fakeServer()
  const member = await signedInWithKeys(browser, server, 'member')
  const owner = await signedInWithKeys(browser, server, 'owner')
  await signedInWithKeys(browser, server, 'friend')

  // A non-operator cannot invite new accounts.
  await member.page
    .getByRole('button', { name: '新しいアカウントに招待する' })
    .click()
  await expect(member.page.getByRole('alert')).toContainText('管理者だけ')

  const link = await makeInvite(member.page, '登録済みの人と確認する')
  await owner.page.goto(link.path)
  await expect(owner.page).toHaveURL(/\/verify\/[0-9a-f-]+$/)
  await owner.page.getByLabel('本人確認コード').fill(link.code)
  await owner.page.getByRole('button', { name: '確認する' }).click()
  await expect(
    owner.page.getByRole('heading', { name: 'Memberさんを確認しました' }),
  ).toBeVisible()

  // The server swaps in another receiving key for the owner.
  server.swapInviteeReceivingWith = 'friend'
  await member.page.reload()
  await expect(member.page.getByRole('alert')).toContainText(
    '「Owner」さんの確認に失敗しました',
  )
  await expect(member.page.getByText('まだいません。')).toBeVisible()
  await member.page.getByRole('button', { name: '了解した' }).click()
  await expect(member.page.getByRole('alert')).toHaveCount(0)
})
