import { apiFetch } from '../api/api-fetch'
import { apiJson, apiRequest, refusal } from '../api/api-request'
import { loadCrypto } from '../crypto'
import type { VaultContents } from '../keys/keyring-types'
import { handlePattern } from './persona'
import type { Persona } from './persona'
import { personaFailure } from './persona-error'
import type { PersonaKeyring } from './persona-store'

// The user's personas on the server (docs/accounts-design.md A2): a
// persona after the first gets keys of its own, kept in the user's vault
// before the server is told of it.

const personaPath = (personaId: string) =>
  `/personas/${encodeURIComponent(personaId)}`

/** The signed-in user's personas, the first one first. */
export async function listPersonas(): Promise<Persona[]> {
  const body = await apiJson<{ personas: Persona[] }>(
    '/personas',
    {},
    personaFailure,
  )
  return body.personas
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
  if (!handlePattern.test(input.handle)) throw refusal(personaFailure, 400)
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
  const response = await apiFetch('/personas', {
    method: 'POST',
    user: keyring.authUserId,
    json: {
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
  throw refusal(personaFailure, response.status)
}

/** The vault without the persona `id`'s keys; unchanged if it has none. */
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
  if (!handlePattern.test(handle)) throw refusal(personaFailure, 400)
  await apiRequest(
    `${personaPath(personaId)}/handle`,
    { method: 'PUT', user, json: { handle } },
    personaFailure,
  )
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
  await apiRequest(
    `${personaPath(personaId)}/visibility`,
    { method: 'PUT', user, json: { public: shown } },
    { ...personaFailure, messages: undefined },
  )
}

/**
 * Deletes a persona (not the first): the server drops its keys, follows
 * and shares; then its secrets leave the vault.
 */
export async function deletePersona(
  keyring: PersonaKeyring,
  personaId: string,
) {
  const response = await apiFetch(personaPath(personaId), {
    method: 'DELETE',
    user: keyring.authUserId,
  })
  if (!response.ok && response.status !== 404)
    throw refusal(personaFailure, response.status)
  await keyring.updateVault((vault) => forget(vault, personaId))
}
