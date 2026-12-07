import type { Store } from '@shizuku86/e2ee'

import { apiOrigin } from './auth-client'
import { loadCrypto } from './crypto'
import { storeCheckpoints } from './keys/checkpoints'

// Personas (顔, docs/accounts-design.md A2) in the browser: a persona after
// the first gets keys of its own, kept in the user's vault before the
// server is told of it, and acts through a store of its own that names it
// in `X-Persona`. The first persona is the user: the keyring's own store.

type VaultContents = { schema: number; [key: string]: unknown }

/** What the keyring lends: the unlocked vault and the way to change it. */
export interface PersonaKeyring {
  authUserId: string
  /** The newest vault contents, read at each call (`useKeyring().readVault`). */
  readVault: () => VaultContents | undefined
  updateVault: (
    change: (vault: VaultContents) => VaultContents | undefined,
  ) => Promise<VaultContents>
}

export interface Persona {
  id: string
  handle: string
  name: string
  bio: string
  iconUrl: string | null
  first: boolean
  /** Shown to anyone at portfolio.shizuku86.com/@handle (A3). */
  public: boolean
}

/** Where a public account's page is. */
export const portfolioOrigin = 'https://portfolio.shizuku86.com'

/** Handles: lowercase ASCII letters, digits and `_`, 3 to 20 long. */
export const handlePattern = /^[a-z0-9_]{3,20}$/

export class PersonaError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    /** Why a public copy was refused: its books were out of date, or the
     * account is no longer public. */
    readonly reason?: 'stale' | 'not-public',
  ) {
    super(message)
  }
}

async function request(
  user: string,
  path: string,
  init: { method?: string; body?: unknown; persona?: string } = {},
) {
  const method = init.method ?? 'GET'
  return fetch(`${apiOrigin}/api/v1${path}`, {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(method === 'GET' ? {} : { 'X-Expected-User': user }),
      ...(init.persona ? { 'X-Persona': init.persona } : {}),
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  })
}

const failure = (status: number) =>
  new PersonaError(
    status === 409
      ? 'このIDはほかで使われています。別のIDにしてください。'
      : status === 403
        ? 'アカウントはこれ以上増やせません（5つまで）。'
        : status === 400
          ? '名前またはIDが正しくありません。'
          : '保存できませんでした。時間をおいてもう一度お試しください。',
    status,
  )

/** The signed-in user's personas, the first one first. */
export async function listPersonas(user: string): Promise<Persona[]> {
  const response = await request(user, '/personas')
  if (!response.ok) throw failure(response.status)
  return ((await response.json()) as { personas: Persona[] }).personas
}

/**
 * Adds a persona: its keys go into the vault first, so they are never lost
 * once the server has the public half; when the server refuses, they are
 * taken out again. Returns the new persona's ID.
 */
export async function createPersona(
  keyring: PersonaKeyring,
  input: { name: string; handle: string },
): Promise<string> {
  if (!handlePattern.test(input.handle)) throw failure(400)
  const { e2ee, sodium } = await loadCrypto()
  const id = crypto.randomUUID()
  const { entry, wire } = e2ee.createPersonaKeys(sodium, id, new Date())
  await keyring.updateVault((vault) => ({
    ...vault,
    personas: {
      ...(vault.personas as Record<string, unknown> | undefined),
      [id]: entry,
    },
  }))
  const response = await request(keyring.authUserId, '/personas', {
    method: 'POST',
    body: {
      id,
      name: input.name,
      handle: input.handle,
      key: {
        signingPublicKey: wire.signingPublicKey,
        receivingPublicKey: wire.receivingPublicKey,
        createdAt: wire.createdAt,
        signature: wire.signature,
      },
    },
  })
  if (response.ok) return id
  // Refused (not merely lost on the way): the keys are of no use.
  if (response.status >= 400 && response.status < 500)
    await keyring
      .updateVault((vault) => forget(vault, id))
      .catch(() => undefined)
  throw failure(response.status)
}

function forget(vault: VaultContents, id: string) {
  const personas = vault.personas as Record<string, unknown> | undefined
  if (!personas?.[id]) return undefined
  const rest = { ...personas }
  delete rest[id]
  return { ...vault, personas: rest }
}

export async function changeHandle(
  user: string,
  personaId: string,
  handle: string,
) {
  if (!handlePattern.test(handle)) throw failure(400)
  const response = await request(
    user,
    `/personas/${encodeURIComponent(personaId)}/handle`,
    { method: 'PUT', body: { handle } },
  )
  if (!response.ok) throw failure(response.status)
}

/**
 * Makes a persona public or not. Made private, the server drops its public
 * copy in the same step.
 */
export async function setPersonaPublic(
  user: string,
  personaId: string,
  shown: boolean,
) {
  const response = await request(
    user,
    `/personas/${encodeURIComponent(personaId)}/visibility`,
    { method: 'PUT', body: { public: shown } },
  )
  if (!response.ok)
    throw new PersonaError(
      '保存できませんでした。時間をおいてもう一度お試しください。',
      response.status,
    )
}

/**
 * Replaces a public persona's copy of its shelf (`shelf`, as `shelfOf`
 * makes it). The main persona is sent without `X-Persona`.
 */
export async function putPublicShelf(
  user: string,
  personaId: string,
  shelf: string,
  readAt: LibraryReadAt,
) {
  const response = await fetch(`${apiOrigin}/api/v1/public/me/shelf`, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Expected-User': user,
      ...(personaId === user ? {} : { 'X-Persona': personaId }),
    },
    body: JSON.stringify({ ...(JSON.parse(shelf) as object), readAt }),
  })
  if (response.ok) return
  const { error } = (await response.json().catch(() => ({}))) as {
    error?: string
  }
  throw new PersonaError(
    '公開の本棚を書けませんでした。',
    response.status,
    error === 'Stale'
      ? 'stale'
      : error === 'Not public'
        ? 'not-public'
        : undefined,
  )
}

/** The library index the books of a copy were read at (A3). */
export interface LibraryReadAt {
  audienceId: string
  epoch: string
  version: string
}

/**
 * Deletes a persona (not the first): the server drops its keys, follows
 * and shares; then its secrets leave the vault.
 */
export async function deletePersona(
  keyring: PersonaKeyring,
  personaId: string,
) {
  const response = await request(
    keyring.authUserId,
    `/personas/${encodeURIComponent(personaId)}`,
    { method: 'DELETE' },
  )
  if (!response.ok && response.status !== 404) throw failure(response.status)
  await keyring.updateVault((vault) => forget(vault, personaId))
}

/** The store that acts as the persona `personaId` (not the first). */
export async function personaStore(
  keyring: PersonaKeyring,
  personaId: string,
): Promise<Store> {
  const { e2ee, sodium } = await loadCrypto()
  const locked = () => new PersonaError('先にパスワードを入力してください。')
  // Read afresh each time: the user's store or another persona's may have
  // pinned someone meanwhile (the people pinned are shared).
  const current = () => {
    const vault = keyring.readVault()
    if (!vault) throw locked()
    return vault
  }
  const entry = e2ee.personaEntry(current(), personaId)
  if (!entry) throw new PersonaError('このアカウントの情報が見つかりません。')
  return e2ee.createStore({
    sodium,
    authUserId: personaId,
    secrets: e2ee.personaSecrets(sodium, entry),
    signingPublicKey: entry.signingPublicKey,
    readVault: () => e2ee.personaVaultView(current(), personaId),
    updateVault: async (change) => {
      const next = await keyring.updateVault((vault) => {
        const view = change(e2ee.personaVaultView(vault, personaId))
        return view ? e2ee.mergePersonaVault(vault, personaId, view) : undefined
      })
      return e2ee.personaVaultView(next, personaId)
    },
    checkpoints: storeCheckpoints,
    transport: {
      request: async (path, init = {}) => {
        const response = await request(keyring.authUserId, path, {
          ...init,
          persona: personaId,
        })
        return {
          status: response.status,
          json: await response.json().catch(() => null),
        }
      },
    },
  })
}
