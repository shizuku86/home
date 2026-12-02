import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// The keys page runs real libsodium in the browser against a mocked API
// that, like the real one, only stores what it is sent.

const masterPassword = 'correct horse battery staple'

async function mockKeys(page: Page) {
  const server = {
    account: null as null | {
      keyVersion: string
      bundles: { kind: number; revision?: string }[]
      vault: { version: string; nonce: string; ciphertext: string }
    },
    posted: [] as string[],
    bundlePuts: 0,
    /** Answer the next bundle replacement as if another tab won. */
    conflict: false,
    /** Whose cookie the API sees; another tab may have signed in. */
    sessionUser: 'keys-user',
    /**
     * The derived login password the server checks (2.5). Unset: the next
     * check sets it, as if the account had just signed up with it.
     */
    loginAuth: undefined as string | undefined,
    /** Every login password value the server was sent. */
    passwordsSent: [] as string[],
  }
  // These tests start with keeping declined, to test keeping explicitly;
  // 'keeps the keys by default' covers the default.
  await page.addInitScript(() => {
    if (localStorage.getItem('e2e-init')) return
    localStorage.setItem('e2e-init', '1')
    localStorage.setItem('shizuku86-e2ee-nohold:keys-user', '1')
  })
  await page.route('**/api/auth/change-password', async (route) => {
    const { currentPassword, newPassword } = route.request().postDataJSON() as {
      currentPassword: string
      newPassword: string
    }
    server.passwordsSent.push(currentPassword, newPassword)
    if (server.loginAuth !== undefined && currentPassword !== server.loginAuth)
      return route.fulfill({
        status: 400,
        json: { code: 'INVALID_PASSWORD', message: 'Invalid password' },
      })
    server.loginAuth = newPassword
    return route.fulfill({ json: { token: null, user: { id: 'keys-user' } } })
  })
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'keys-user', name: 'Test', email: 'test@example.invalid' },
        session: {
          id: 's',
          userId: 'keys-user',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/keys/me', async (route) => {
    const request = route.request()
    if (
      request.method() === 'POST' &&
      request.headers()['x-expected-user'] !== server.sessionUser
    )
      return route.fulfill({ status: 409, json: { error: 'user changed' } })
    if (request.method() === 'POST') {
      server.posted.push(request.postData() ?? '')
      const account = request.postDataJSON() as NonNullable<
        typeof server.account
      >
      // Stored bundles carry a revision, as the real API returns them.
      account.bundles = account.bundles.map((b) => ({ ...b, revision: '1' }))
      server.account = account
      return route.fulfill({ status: 201, json: { ok: true } })
    }
    return route.fulfill({ json: { account: server.account } })
  })
  await page.route('**/api/v1/keys/me/bundle', async (route) => {
    const { bundle, expectedRevision } = route.request().postDataJSON() as {
      bundle: { kind: number }
      expectedRevision: string
    }
    if (route.request().headers()['x-expected-user'] !== server.sessionUser)
      return route.fulfill({ status: 409, json: { error: 'user changed' } })
    server.bundlePuts++
    server.posted.push(route.request().postData() ?? '')
    const current = server.account?.bundles.find((b) => b.kind === bundle.kind)
    if (server.conflict || current?.revision !== expectedRevision) {
      server.conflict = false
      return route.fulfill({ status: 409, json: { error: 'changed' } })
    }
    if (server.account)
      server.account.bundles = server.account.bundles.map((b) =>
        b.kind === bundle.kind
          ? { ...bundle, revision: String(Number(b.revision) + 1) }
          : b,
      )
    return route.fulfill({ json: { ok: true } })
  })
  return server
}

async function createKeys(page: Page) {
  await page.goto('/settings/keys')
  await expect(
    page.getByRole('heading', { name: '暗号化を始める' }),
  ).toBeVisible()
  await page.getByLabel('ログインのパスワード').fill(masterPassword)
  await page.getByRole('button', { name: '始める' }).click()
  const recoveryKey = (await page.getByTestId('recovery-key').textContent())!
  expect(recoveryKey).toMatch(
    /^([0-9A-HJKMNP-TV-Z]{4}-){12}[0-9A-HJKMNP-TV-Z]{4}$/,
  )
  const label = await page
    .getByText(/番目の4文字を入力してください/)
    .textContent()
  const position = Number(/(\d+)番目/.exec(label!)![1])
  return { recoveryKey, group: recoveryKey.split('-')[position - 1] }
}

test('creates keys only after the recovery key is confirmed', async ({
  page,
}) => {
  const server = await mockKeys(page)
  const { group } = await createKeys(page)
  const input = page.getByLabel(/番目の4文字を入力してください/)
  await input.fill(group === 'AAAA' ? 'BBBB' : 'AAAA')
  await page.getByRole('button', { name: '保存して始める' }).click()
  await expect(page.getByRole('alert')).toContainText('入力した文字が違います')
  expect(server.posted).toHaveLength(0)

  await input.fill(group.toLowerCase())
  await page.getByRole('button', { name: '保存して始める' }).click()
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
  await expect(page.getByTestId('key-fingerprint')).toHaveText(
    /^([0-9a-f]{4} ){15}[0-9a-f]{4}$/,
  )
  // Neither the password nor the recovery key leaves the browser: the
  // server checked only the derived login value.
  expect(server.posted).toHaveLength(1)
  expect(server.posted[0]).not.toContain(masterPassword)
  expect(server.passwordsSent.length).toBeGreaterThan(0)
  for (const sent of server.passwordsSent) {
    expect(sent).not.toBe(masterPassword)
    expect(server.posted[0]).not.toContain(sent)
  }
})

test('locks, refuses a wrong password and unlocks again', async ({ page }) => {
  await mockKeys(page)
  const { group } = await createKeys(page)
  await page.getByLabel(/番目の4文字を入力してください/).fill(group)
  await page.getByRole('button', { name: '保存して始める' }).click()
  await page.getByRole('button', { name: '閉じる', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'パスワードの確認' }),
  ).toBeVisible()

  await page.getByLabel('パスワード', { exact: true }).fill('not the password')
  await page.getByRole('button', { name: '開く', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('パスワードが違います。')

  await page.getByLabel('パスワード', { exact: true }).fill(masterPassword)
  await page.getByRole('button', { name: '開く', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
})

test('recovers with the recovery key and sets a new password', async ({
  page,
}) => {
  const server = await mockKeys(page)
  const { recoveryKey, group } = await createKeys(page)
  await page.getByLabel(/番目の4文字を入力してください/).fill(group)
  await page.getByRole('button', { name: '保存して始める' }).click()
  await page.getByRole('button', { name: '閉じる', exact: true }).click()

  await page.getByRole('button', { name: 'パスワードを忘れた' }).click()
  await page.getByLabel('リカバリーキー').fill(recoveryKey.replaceAll('-', ' '))
  // A password the server does not take is refused before anything changes.
  await page.getByLabel('いまのログインのパスワード').fill('a brand new phrase')
  await page.getByRole('button', { name: '開く', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(
    'ログインのパスワードが違います。',
  )
  expect(server.bundlePuts).toBe(0)
  // The login password was reset on the server meanwhile.
  server.loginAuth = undefined
  await page.getByRole('button', { name: '開く', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
  expect(server.bundlePuts).toBe(1)
  expect(server.posted.join('')).not.toContain('a brand new phrase')

  await page.getByRole('button', { name: '閉じる', exact: true }).click()
  await page
    .getByLabel('パスワード', { exact: true })
    .fill('a brand new phrase')
  await page.getByRole('button', { name: '開く', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
})

async function setUpUnlocked(page: Page) {
  const server = await mockKeys(page)
  const { group } = await createKeys(page)
  await page.getByLabel(/番目の4文字を入力してください/).fill(group)
  await page.getByRole('button', { name: '保存して始める' }).click()
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
  return server
}

test('keeps the keys by default, so a reload asks nothing', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('e2e-init', '1'))
  await setUpUnlocked(page)
  await expect(page.getByTestId('holding-state')).toHaveText(
    'この端末で保持しています。',
  )
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
})

test('keeps the keys on this device and still checks the vault', async ({
  page,
}) => {
  const server = await setUpUnlocked(page)
  await page.getByRole('button', { name: '保持する' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'この端末で鍵を保持します。',
  )

  // Kept: a reload opens the keys without the password.
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()

  // The server answers with a changed vault: refuse, do not open.
  const vault = server.account!.vault
  const flipped = vault.ciphertext.startsWith('A') ? 'B' : 'A'
  server.account!.vault = {
    ...vault,
    ciphertext: flipped + vault.ciphertext.slice(1),
  }
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('開けません')
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toHaveCount(0)

  // This device has seen a newer vault than the server now serves.
  server.account!.vault = vault
  await page.evaluate(() =>
    localStorage.setItem(
      'shizuku86-e2ee-checkpoint:keys-user',
      JSON.stringify({ keyVersion: '1', vaultVersion: '2' }),
    ),
  )
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('古い鍵の状態')
})

test('signing out erases kept keys even while another connection is open', async ({
  page,
}) => {
  await setUpUnlocked(page)
  await page.getByRole('button', { name: '保持する' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'この端末で鍵を保持します。',
  )
  await page.route('**/api/auth/sign-out', (route) =>
    route.fulfill({ json: { success: true } }),
  )
  await page.goto('/settings/security')
  // Another tab's open connection that ignores the deletion request.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.open('shizuku86-e2ee')
        req.onsuccess = () => {
          ;(window as unknown as { held: IDBDatabase }).held = req.result
          resolve()
        }
      }),
  )
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.waitForURL('**/login')
  // Read through the connection that is still open: a new one would wait
  // for the pending deletion.
  const remaining = await page.evaluate(
    () =>
      new Promise<IDBValidKey[]>((resolve) => {
        const db = (window as unknown as { held: IDBDatabase }).held
        const keys = db
          .transaction('device', 'readonly')
          .objectStore('device')
          .getAllKeys()
        keys.onsuccess = () => resolve(keys.result)
      }),
  )
  // Only the erase count remains: no wrapping key, no user's keys.
  expect(remaining).toEqual(['erasures'])
})

test('a slow answer for the previous sign-in cannot bring its keys back', async ({
  page,
}) => {
  await setUpUnlocked(page)
  await page.getByRole('button', { name: '保持する' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'この端末で鍵を保持します。',
  )
  let signedIn = true
  let sawSignedOut = () => {}
  const signedOut = new Promise<void>((resolve) => (sawSignedOut = resolve))
  await page.route('**/api/auth/get-session*', async (route) => {
    if (signedIn) return route.fallback()
    await route.fulfill({ json: null })
    sawSignedOut()
  })
  await page.route('**/api/auth/sign-out', (route) => {
    signedIn = false
    return route.fulfill({ json: { success: true } })
  })
  // The next read of the keys hangs until the test lets it through.
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/v1/keys/me', async (route) => {
    await released
    return route.fallback()
  })
  await page.goto('/settings/keys')
  // Inside the app (no reload), so the hanging read stays in flight.
  await page.evaluate(() => {
    history.pushState({}, '', '/settings/security')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.waitForURL('**/login')
  // The page has learnt it is signed out; only then does the old answer come.
  await signedOut
  await page.waitForTimeout(200)
  release()
  // Let the late answer arrive and be handled.
  await page.waitForTimeout(500)
  // Back to the keys page inside the app (no reload): still signed out.
  await page.evaluate(() => {
    history.pushState({}, '', '/settings/keys')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(
    page.getByRole('heading', { name: 'ログインが必要です' }),
  ).toBeVisible()
  await expect(page.getByText('この端末で開いています')).toHaveCount(0)
})

test('does not save one user’s new keys after another user signed in', async ({
  page,
}) => {
  const server = await mockKeys(page)
  const { group } = await createKeys(page)
  // Another tab signs in as someone else before this one saves.
  server.sessionUser = 'someone-else'
  await page.getByLabel(/番目の4文字を入力してください/).fill(group)
  await page.getByRole('button', { name: '保存して始める' }).click()
  await expect(page.getByRole('alert')).toContainText(
    'ログイン中の利用者が変わりました',
  )
  expect(server.account).toBeNull()
})

test('signing out while the keys are being kept leaves nothing behind', async ({
  page,
}) => {
  // Hold every WebCrypto encryption until the test releases it.
  await page.addInitScript(() => {
    const original = crypto.subtle.encrypt.bind(crypto.subtle)
    const gate = window as unknown as {
      releaseEncrypt?: () => void
      encryptWaiting?: boolean
    }
    crypto.subtle.encrypt = async (...args: Parameters<typeof original>) => {
      gate.encryptWaiting = true
      await new Promise<void>((resolve) => (gate.releaseEncrypt = resolve))
      return original(...args)
    }
  })
  await setUpUnlocked(page)
  await page.route('**/api/auth/sign-out', (route) =>
    route.fulfill({ json: { success: true } }),
  )
  let signedIn = true
  let sawSignedOut = () => {}
  const signedOut = new Promise<void>((resolve) => (sawSignedOut = resolve))
  await page.route('**/api/auth/get-session*', async (route) => {
    if (signedIn) return route.fallback()
    await route.fulfill({ json: null })
    sawSignedOut()
  })
  await page.getByRole('button', { name: '保持する' }).click()
  await page.waitForFunction(
    () => (window as unknown as { encryptWaiting?: boolean }).encryptWaiting,
  )
  // Sign out inside the app while the encryption is still waiting.
  await page.evaluate(() => {
    history.pushState({}, '', '/settings/security')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  signedIn = false
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.waitForURL('**/login')
  // The page has learnt it is signed out and erased the device keys; only
  // then does the delayed encryption finish.
  await signedOut
  await page.waitForTimeout(200)
  await page.evaluate(() =>
    (window as unknown as { releaseEncrypt: () => void }).releaseEncrypt(),
  )
  await page.waitForTimeout(300)
  const remaining = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const req = indexedDB.open('shizuku86-e2ee')
        req.onupgradeneeded = () => req.result.createObjectStore('device')
        req.onsuccess = () => {
          const db = req.result
          const count = db
            .transaction('device', 'readonly')
            .objectStore('device')
            .count()
          count.onsuccess = () => {
            db.close()
            resolve(count.result)
          }
        }
      }),
  )
  // The wrapping key may be recreated; the user's keys must not be there.
  const kept = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const req = indexedDB.open('shizuku86-e2ee')
        req.onsuccess = () => {
          const db = req.result
          const get = db
            .transaction('device', 'readonly')
            .objectStore('device')
            .get('user:keys-user')
          get.onsuccess = () => {
            db.close()
            resolve(get.result !== undefined)
          }
        }
      }),
  )
  expect(kept).toBe(false)
  expect(remaining).toBeLessThanOrEqual(1)
})

test('a kept-keys write finishing after the erase but before the session updates is dropped', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = crypto.subtle.encrypt.bind(crypto.subtle)
    const gate = window as unknown as {
      releaseEncrypt?: () => void
      encryptWaiting?: boolean
    }
    crypto.subtle.encrypt = async (...args: Parameters<typeof original>) => {
      gate.encryptWaiting = true
      await new Promise<void>((resolve) => (gate.releaseEncrypt = resolve))
      return original(...args)
    }
  })
  await setUpUnlocked(page)
  await page.route('**/api/auth/sign-out', (route) =>
    route.fulfill({ json: { success: true } }),
  )
  // After sign-out, the page only learns it is signed out when the test
  // lets the session answer through.
  let signedIn = true
  let openSession = () => {}
  const sessionGate = new Promise<void>((resolve) => (openSession = resolve))
  await page.route('**/api/auth/get-session*', async (route) => {
    if (signedIn) return route.fallback()
    await sessionGate
    return route.fulfill({ json: null })
  })
  await page.getByRole('button', { name: '保持する' }).click()
  await page.waitForFunction(
    () => (window as unknown as { encryptWaiting?: boolean }).encryptWaiting,
  )
  await page.evaluate(() => {
    history.pushState({}, '', '/settings/security')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  signedIn = false
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.waitForURL('**/login')
  // The erase has run; the session has not updated yet. Finish the write.
  await page.evaluate(() =>
    (window as unknown as { releaseEncrypt: () => void }).releaseEncrypt(),
  )
  await page.waitForTimeout(300)
  const kept = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const req = indexedDB.open('shizuku86-e2ee')
        req.onupgradeneeded = () => req.result.createObjectStore('device')
        req.onsuccess = () => {
          const db = req.result
          const get = db
            .transaction('device', 'readonly')
            .objectStore('device')
            .get('user:keys-user')
          get.onsuccess = () => {
            db.close()
            resolve(get.result !== undefined)
          }
        }
      }),
  )
  openSession()
  expect(kept).toBe(false)
})

test('says so when the kept keys cannot be removed', async ({ page }) => {
  await setUpUnlocked(page)
  await page.getByRole('button', { name: '保持する' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'この端末で鍵を保持します。',
  )
  await page.evaluate(() => {
    IDBObjectStore.prototype.delete = () => {
      throw new DOMException('blocked', 'UnknownError')
    }
  })
  await page.getByRole('button', { name: '保持をやめる' }).click()
  await expect(page.getByRole('status')).toContainText('鍵を消せませんでした')
  await expect(page.getByTestId('holding-state')).toHaveText(
    'この端末で保持しています。',
  )
})

test('reports a removal whose transaction aborts', async ({ page }) => {
  await setUpUnlocked(page)
  await page.getByRole('button', { name: '保持する' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'この端末で鍵を保持します。',
  )
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (
      this: IDBObjectStore,
      ...args: Parameters<typeof original>
    ) {
      const result = original.apply(this, args)
      // The last request of the removal succeeds, then the whole
      // transaction is rolled back before it commits.
      if (args[1] === 'erasures')
        result.addEventListener('success', () => this.transaction.abort())
      return result
    }
  })
  await page.getByRole('button', { name: '保持をやめる' }).click()
  await expect(page.getByRole('status')).toContainText('鍵を消せませんでした')
  await expect(page.getByTestId('holding-state')).toHaveText(
    'この端末で保持しています。',
  )
})

test('a sign-out in another tab drops a write still running here', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    const original = crypto.subtle.encrypt.bind(crypto.subtle)
    const gate = window as unknown as {
      releaseEncrypt?: () => void
      encryptWaiting?: boolean
    }
    crypto.subtle.encrypt = async (...args: Parameters<typeof original>) => {
      gate.encryptWaiting = true
      await new Promise<void>((resolve) => (gate.releaseEncrypt = resolve))
      return original(...args)
    }
  })
  await setUpUnlocked(page)
  await page.getByRole('button', { name: '保持する' }).click()
  await page.waitForFunction(
    () => (window as unknown as { encryptWaiting?: boolean }).encryptWaiting,
  )
  // Another tab of the same browser signs out and erases the device keys.
  const other = await context.newPage()
  await other.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'keys-user', name: 'Test', email: 'test@example.invalid' },
        session: {
          id: 's',
          userId: 'keys-user',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await other.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await other.route('**/api/auth/sign-out', (route) =>
    route.fulfill({ json: { success: true } }),
  )
  await other.goto('/settings/security')
  await other.getByRole('button', { name: 'ログアウト' }).click()
  await other.waitForURL('**/login')
  // Now the first tab's encryption finishes and tries to write.
  await page.evaluate(() =>
    (window as unknown as { releaseEncrypt: () => void }).releaseEncrypt(),
  )
  await page.waitForTimeout(300)
  const kept = await other.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const req = indexedDB.open('shizuku86-e2ee')
        req.onupgradeneeded = () => req.result.createObjectStore('device')
        req.onsuccess = () => {
          const db = req.result
          const get = db
            .transaction('device', 'readonly')
            .objectStore('device')
            .get('user:keys-user')
          get.onsuccess = () => {
            db.close()
            resolve(get.result !== undefined)
          }
        }
      }),
  )
  expect(kept).toBe(false)
})

/**
 * Holds calls of the named WebCrypto method (runs in the page): each call
 * waits until the test releases it with `releaseGate(name)`.
 */
function gateWebCrypto(name: string) {
  const subtle = crypto.subtle as unknown as {
    [key: string]: (...args: unknown[]) => Promise<unknown>
  }
  const original = subtle[name].bind(crypto.subtle)
  const page = window as unknown as {
    gates?: { [name: string]: { waiting: number; release?: () => void } }
    releaseGate?: (name?: string) => void
    gateWaiting?: boolean
  }
  page.gates ??= {}
  const gate = (page.gates[name] = { waiting: 0 } as {
    waiting: number
    release?: () => void
  })
  page.releaseGate = (which?: string) => {
    const target = page.gates![which ?? name]
    target.release?.()
  }
  subtle[name] = async (...args: unknown[]) => {
    gate.waiting++
    page.gateWaiting = true
    await new Promise<void>((resolve) => (gate.release = resolve))
    gate.waiting--
    return original(...args)
  }
}

async function waitAtGate(tab: Page, name: string) {
  await tab.waitForFunction(
    (which) =>
      ((window as unknown as { gates?: { [n: string]: { waiting: number } } })
        .gates?.[which]?.waiting ?? 0) > 0,
    name,
  )
}

async function release(tab: Page, name: string) {
  await tab.evaluate(
    (which) =>
      (window as unknown as { releaseGate: (n: string) => void }).releaseGate(
        which,
      ),
    name,
  )
}

async function signedInPage(page: Page) {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'keys-user', name: 'Test', email: 'test@example.invalid' },
        session: {
          id: 's',
          userId: 'keys-user',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/auth/sign-out', (route) =>
    route.fulfill({ json: { success: true } }),
  )
}

async function storedKeys(page: Page) {
  return page.evaluate(
    () =>
      new Promise<IDBValidKey[]>((resolve) => {
        const req = indexedDB.open('shizuku86-e2ee')
        req.onupgradeneeded = () => req.result.createObjectStore('device')
        req.onsuccess = () => {
          const db = req.result
          const keys = db
            .transaction('device', 'readonly')
            .objectStore('device')
            .getAllKeys()
          keys.onsuccess = () => {
            db.close()
            resolve(keys.result)
          }
        }
      }),
  )
}

test('a sign-out in another tab while the wrapping key is made leaves no key', async ({
  page,
  context,
}) => {
  await page.addInitScript(gateWebCrypto, 'generateKey')
  await setUpUnlocked(page)
  await page.getByRole('button', { name: '保持する' }).click()
  await page.waitForFunction(
    () => (window as unknown as { gateWaiting?: boolean }).gateWaiting,
  )
  const other = await context.newPage()
  await signedInPage(other)
  await other.goto('/settings/security')
  await other.getByRole('button', { name: 'ログアウト' }).click()
  await other.waitForURL('**/login')
  await page.evaluate(() =>
    (window as unknown as { releaseGate: () => void }).releaseGate(),
  )
  // This tab says it did not keep them, instead of claiming it did.
  await expect(page.getByRole('status')).toContainText('保持しませんでした')
  expect(await storedKeys(other)).toEqual(['erasures'])
})

test('two tabs keeping the keys at once both use the stored wrapping key', async ({
  page,
  context,
}) => {
  const server = await setUpUnlocked(page)
  const second = await context.newPage()
  await signedInPage(second)
  await second.route('**/api/v1/keys/me', (route) =>
    route.fulfill({ json: { account: server.account } }),
  )
  await second.goto('/settings/keys')
  await second.getByLabel('パスワード', { exact: true }).fill(masterPassword)
  await second.getByRole('button', { name: '開く', exact: true }).click()
  await expect(
    second.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
  // Hold both tabs' key creation and encryption, then interleave them so
  // that A stores its wrapping key, B stores another one, and A writes its
  // kept keys last: only one wrapping key may ever be used.
  for (const tab of [page, second]) {
    await tab.evaluate(gateWebCrypto, 'generateKey')
    await tab.evaluate(gateWebCrypto, 'encrypt')
  }
  await page.getByRole('button', { name: '保持する' }).click()
  await second.getByRole('button', { name: '保持する' }).click()
  await waitAtGate(page, 'generateKey')
  await waitAtGate(second, 'generateKey')
  await release(page, 'generateKey')
  await waitAtGate(page, 'encrypt')
  await release(second, 'generateKey')
  await waitAtGate(second, 'encrypt')
  await release(second, 'encrypt')
  await expect(second.getByRole('status')).toHaveText(
    'この端末で鍵を保持します。',
  )
  await release(page, 'encrypt')
  await expect(page.getByRole('status')).toHaveText(
    'この端末で鍵を保持します。',
  )
  // Whatever tab wrote last, the kept keys open with the stored key.
  const third = await context.newPage()
  await signedInPage(third)
  await third.route('**/api/v1/keys/me', (route) =>
    route.fulfill({ json: { account: server.account } }),
  )
  await third.goto('/settings/keys')
  await expect(
    third.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
})

test('unlocking does not claim to keep keys another tab stopped keeping', async ({
  page,
  context,
}) => {
  const server = await setUpUnlocked(page)
  await page.getByRole('button', { name: '保持する' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'この端末で鍵を保持します。',
  )
  await page.getByRole('button', { name: '閉じる', exact: true }).click()
  // Unlocking re-keeps the keys; hold that write.
  await page.evaluate(gateWebCrypto, 'encrypt')
  await page.getByLabel('パスワード', { exact: true }).fill(masterPassword)
  await page.getByRole('button', { name: '開く', exact: true }).click()
  await waitAtGate(page, 'encrypt')
  // Meanwhile another tab stops keeping the keys on this device.
  const other = await context.newPage()
  await signedInPage(other)
  await other.route('**/api/v1/keys/me', (route) =>
    route.fulfill({ json: { account: server.account } }),
  )
  await other.goto('/settings/keys')
  await other.getByRole('button', { name: '保持をやめる' }).click()
  await expect(other.getByRole('status')).toHaveText(
    'この端末での保持をやめました。',
  )
  await release(page, 'encrypt')
  await expect(
    page.getByRole('heading', { name: 'この端末で開いています' }),
  ).toBeVisible()
  await expect(page.getByTestId('holding-state')).toHaveText(
    'この端末では保持していません。',
  )
  expect(await storedKeys(other)).not.toContain('user:keys-user')
})

test('the rollback checkpoint survives signing out and back in', async ({
  page,
}) => {
  const server = await setUpUnlocked(page)
  // This device has seen vault version 2; the server now serves version 1.
  await page.evaluate(() =>
    localStorage.setItem(
      'shizuku86-e2ee-checkpoint:keys-user',
      JSON.stringify({ keyVersion: '1', vaultVersion: '2' }),
    ),
  )
  await page.route('**/api/auth/sign-out', (route) =>
    route.fulfill({ json: { success: true } }),
  )
  await page.goto('/settings/security')
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.waitForURL('**/login')
  // Signed in again (the session mock still answers), the old state is refused.
  await page.goto('/settings/keys')
  await page.getByLabel('パスワード', { exact: true }).fill(masterPassword)
  await page.getByRole('button', { name: '開く', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('古い鍵の状態')
  expect(server.account).not.toBeNull()
})
