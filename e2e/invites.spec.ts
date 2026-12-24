import { expect, test } from '@playwright/test'
import type { BrowserContext } from '@playwright/test'

// Invites: the operator makes a short link, the invited person signs up
// with it and nothing else. Two browsers against one mocked API.

const password = 'correct horse battery staple'

type Invite = { id: string; usedBy?: string; createdAt: number }

function fakeServer() {
  return {
    names: { owner: 'Owner', friend: 'Friend' } as Record<string, string>,
    accounts: {} as Partial<Record<string, unknown>>,
    invites: new Map<string, Invite>(),
    /** Every sign-up body the server was sent. */
    redeemed: [] as { name: string; email: string; password: string }[],
  }
}
type Server = ReturnType<typeof fakeServer>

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
  await context.route('**/api/v1/keys/me', async (route) => {
    const user = session.user
    if (!user) return route.fulfill({ status: 401, json: { error: 'no' } })
    if (route.request().method() === 'POST') {
      server.accounts[user] = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: { ok: true } })
    }
    return route.fulfill({ json: { account: server.accounts[user] ?? null } })
  })
  await context.route(/\/api\/v1\/invites(\/.*)?$/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(
      /^\/api\/v1\/invites/,
      '',
    )
    const method = request.method()
    if (path === '' && method === 'POST') {
      if (session.user !== 'owner')
        return route.fulfill({ status: 403, json: { error: 'no' } })
      const id = `abc${server.invites.size}defghj`.slice(0, 10)
      server.invites.set(id, { id, createdAt: Date.now() })
      return route.fulfill({
        status: 201,
        json: { id, expiresAt: Date.now() + 1e9 },
      })
    }
    if (path === '' && method === 'GET')
      return route.fulfill({
        json: {
          invites: [...server.invites.values()].map((invite) => ({
            id: invite.id,
            createdAt: invite.createdAt,
            expiresAt: invite.createdAt + 1e9,
            usedAt: invite.usedBy ? invite.createdAt : null,
            invitee: invite.usedBy
              ? { id: invite.usedBy, name: server.names[invite.usedBy] }
              : null,
          })),
        },
      })
    const [, id, action] = path.split('/')
    const invite = server.invites.get(id)
    if (method === 'DELETE') {
      server.invites.delete(id)
      return route.fulfill({ json: { ok: true } })
    }
    if (!invite || invite.usedBy)
      return route.fulfill({ status: 410, json: { error: 'gone' } })
    if (method === 'GET' && !action)
      return route.fulfill({ json: { inviter: 'Owner' } })
    if (method === 'POST' && action === 'redeem') {
      const body = request.postDataJSON() as Server['redeemed'][number]
      server.redeemed.push(body)
      invite.usedBy = 'friend'
      session.user = 'friend'
      return route.fulfill({ status: 201, json: { userId: 'friend' } })
    }
    return route.fulfill({ status: 404, json: { error: 'none' } })
  })
}

test('a short link is all it takes to sign up', async ({ browser }) => {
  const server = fakeServer()
  const ownerContext = await browser.newContext()
  await ownerContext.grantPermissions(['clipboard-read', 'clipboard-write'])
  await connect(ownerContext, server, { user: 'owner' })
  const owner = await ownerContext.newPage()
  await owner.goto('/old/settings/invites')
  await owner.getByRole('button', { name: '招待リンクを作る' }).click()
  const url = (await owner.getByTestId('invite-url').textContent())!
  expect(url).toMatch(/\/i\/[a-z0-9]{10}$/)
  // No code, nothing else to pass on.
  await expect(owner.getByText(/確認コード/)).toHaveCount(0)

  const friendContext = await browser.newContext()
  await connect(friendContext, server, {})
  const friend = await friendContext.newPage()
  await friend.goto(new URL(url).pathname)
  await expect(friend.getByText('Ownerさんからの招待です。')).toBeVisible()
  await friend.getByLabel('表示名').fill('Friend')
  await friend.getByLabel('メールアドレス').fill('friend@example.invalid')
  await friend.getByLabel('パスワード（12文字以上）').fill(password)
  await friend.getByRole('button', { name: 'アカウントを作る' }).click()
  await friend.waitForURL('**/library')

  // The password itself never reaches the server (2.5).
  expect(server.redeemed).toHaveLength(1)
  expect(server.redeemed[0].password).not.toBe(password)
  expect(server.redeemed[0].password).toMatch(/^[A-Za-z0-9_-]{43}$/)
  // The keys are made without asking anything.
  await expect.poll(() => server.accounts.friend).toBeTruthy()
  expect(JSON.stringify(server.accounts.friend)).not.toContain(password)
  await expect(friend.getByText(/リカバリー|キーを控え/)).toHaveCount(0)

  await owner.reload()
  await expect(owner.getByText('Friend')).toBeVisible()
  await ownerContext.close()
  await friendContext.close()
})

test('a used or unknown link says so', async ({ page, context }) => {
  const server = fakeServer()
  server.invites.set('usedusedus', {
    id: 'usedusedus',
    usedBy: 'friend',
    createdAt: Date.now(),
  })
  await connect(context, server, {})
  await page.goto('/i/usedusedus')
  await expect(
    page.getByRole('heading', { name: 'この招待は使えません' }),
  ).toBeVisible()
})

test('only the operator can make a link', async ({ page, context }) => {
  const server = fakeServer()
  await connect(context, server, { user: 'friend' })
  await page.goto('/old/settings/invites')
  await page.getByRole('button', { name: '招待リンクを作る' }).click()
  await expect(page.getByRole('alert')).toHaveText(
    '招待できるのは管理者だけです。',
  )
})
