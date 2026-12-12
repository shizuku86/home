import type { Page } from '@playwright/test'

import {
  createAccount,
  createStore,
  deriveLoginSecrets,
  loadSodium,
  readVault,
  sealNextVault,
} from '../../packages/e2ee/src/index'
import type {
  BundleSecrets,
  Sodium,
  Store,
  WireAccount,
} from '../../packages/e2ee/src/index'
import { apiRequestInit } from '../../apps/web/src/lib/api/api-init'
import { openSpace } from '../../apps/web/src/lib/sealed-space/open-space'
import type {
  SpaceName,
  SpaceVault,
} from '../../apps/web/src/lib/sealed-space/open-space'
import type { Backend } from './backend'
import { CookieJar } from './cookie-jar'

type Vault = { schema: number; [key: string]: unknown }

/**
 * A user signed up with the real API as the web app does it (the login
 * password derived from the password, docs/e2ee-design.md 2.5, and the
 * keys made and registered), with their keys held here: what a test puts
 * in place is written with them, encrypted, as the browser would.
 */
export class Owner {
  private vault: Vault = { schema: 1 }
  private vaultVersion = 1n
  private checkpoints = new Map<string, bigint>()
  readonly store: Store

  private constructor(
    readonly backend: Backend,
    private readonly sodium: Sodium,
    private readonly secrets: BundleSecrets,
    private readonly signingPublicKey: string,
    readonly id: string,
    readonly email: string,
    readonly password: string,
    readonly name: string,
    readonly jar: CookieJar,
  ) {
    this.store = createStore({
      sodium,
      authUserId: id,
      secrets,
      signingPublicKey,
      readVault: () => this.vault,
      updateVault: (change) => this.updateVault(change),
      checkpoints: {
        get: (key) => this.checkpoints.get(key) ?? 0n,
        raise: (key, value) => {
          if (value > (this.checkpoints.get(key) ?? 0n))
            this.checkpoints.set(key, value)
        },
      },
      transport: {
        request: async (path, init = {}) => {
          const response = await this.api(path, init.method, init.body)
          return {
            status: response.status,
            json: await response.json().catch(() => null),
          }
        },
      },
    })
  }

  /** Signs up the operator (the one account needing no invite). */
  static signUp(
    backend: Backend,
    profile: { email?: string; password?: string; name?: string } = {},
  ): Promise<Owner> {
    return Owner.create(backend, profile, (jar, body) =>
      backend.fetch(
        '/api/auth/sign-up/email',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        jar,
      ),
    )
  }

  /** Signs up someone with an invite of `inviter`, as the invite page does. */
  static async invited(
    backend: Backend,
    inviter: Owner,
    profile: { email: string; password?: string; name?: string },
  ): Promise<Owner> {
    const invite = await inviter.expect(inviter.api('/invites', 'POST', {}))
    const { id } = (await invite.json()) as { id: string }
    return Owner.create(backend, profile, (jar, body) =>
      backend.fetch(
        `/api/v1/invites/${id}/redeem`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        jar,
      ),
    )
  }

  private static async create(
    backend: Backend,
    {
      email = 'owner@example.invalid',
      password = 'correct horse battery staple',
      name = 'しずく',
    }: { email?: string; password?: string; name?: string },
    send: (
      jar: CookieJar,
      body: { email: string; password: string; name: string },
    ) => Promise<Response>,
  ): Promise<Owner> {
    const sodium = await loadSodium()
    const login = deriveLoginSecrets(sodium, email, password)
    const jar = new CookieJar()
    const response = await send(jar, { email, password: login.auth, name })
    if (!response.ok) throw new Error(`sign-up failed: ${response.status}`)
    const body = (await response.json()) as {
      user?: { id: string }
      userId?: string
    }
    const userId = body.user?.id ?? body.userId
    if (!userId) throw new Error('sign-up gave no user')
    const created = createAccount(sodium, userId, login.unlock, new Date())
    const owner = new Owner(
      backend,
      sodium,
      created.secrets,
      created.wire.signingPublicKey,
      userId,
      email,
      password,
      name,
      jar,
    )
    await owner.expect(owner.api('/keys/me', 'POST', created.wire))
    await owner.updateVault(() => undefined)
    return owner
  }

  /** Signs the page's browser in as this user (their session, shared). */
  signInBrowser() {
    this.backend.browser = this.jar
  }

  /**
   * Opens a page and the keys on it with the password, as a user would.
   * The keys are kept on the device, so later pages ask nothing.
   */
  async enter(page: Page, path: string) {
    await page.goto(path)
    await this.unlock(page)
  }

  /** Opens the keys on the page shown, with the password, as a user would. */
  async unlock(page: Page) {
    await page.getByLabel('パスワード', { exact: true }).fill(this.password)
    await page.getByRole('button', { name: '続ける' }).click()
  }

  /** The audience a kind of records is kept in, made the first time. */
  async space(space: SpaceName, make = () => this.store.createAudience()) {
    // The page may have changed the vault since (made the space itself).
    await this.updateVault(() => undefined)
    return openSpace({
      space,
      user: this.id,
      readVault: () => this.vault as SpaceVault,
      updateVault: (change) =>
        this.updateVault((vault) => change(vault as SpaceVault) as Vault),
      make,
      fetch: (path, init) =>
        this.backend.fetch(`/api/v1${path}`, apiRequestInit(init), this.jar),
    })
  }

  /** One request to the API as this user (`path` below `/api/v1`). */
  api(path: string, method = 'GET', body?: unknown) {
    return this.backend.fetch(
      `/api/v1${path}`,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(method === 'GET' ? {} : { 'X-Expected-User': this.id }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      this.jar,
    )
  }

  async expect(response: Promise<Response>) {
    const answer = await response
    if (!answer.ok) throw new Error(`${answer.url}: ${answer.status}`)
    return answer
  }

  /** The vault as the server keeps it now (read again). */
  readVaultNow() {
    return this.updateVault(() => undefined)
  }

  /** Changes the vault on the server, as another of the user's devices would. */
  changeVault(change: (vault: Vault) => Vault | undefined) {
    return this.updateVault(change)
  }

  /** Changes the vault on the server, as the keyring does. */

  private async updateVault(change: (vault: Vault) => Vault | undefined) {
    for (;;) {
      const { account } = (await (await this.api('/keys/me')).json()) as {
        account: WireAccount
      }
      const current = readVault(this.sodium, this.id, account, this.secrets, {
        keyVersion: 1n,
        vaultVersion: this.vaultVersion,
      })
      this.vault = current.vault
      this.vaultVersion = current.vaultVersion
      const next = change(structuredClone(this.vault))
      if (!next) return this.vault
      const written = await this.api('/keys/me/vault', 'PUT', {
        keyVersion: account.keyVersion,
        expectedVersion: current.vaultVersion.toString(),
        vault: sealNextVault(
          this.sodium,
          this.secrets,
          current.vaultVersion,
          next,
        ),
      })
      if (written.status === 409) continue
      if (!written.ok) throw new Error(`vault: ${written.status}`)
      this.vault = next
      this.vaultVersion = current.vaultVersion + 1n
      return this.vault
    }
  }
}
