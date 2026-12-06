import { apiOrigin } from '../auth-client'

/** The kinds of records, each kept in an audience of its own. */
export type SpaceName = 'library' | 'items' | 'food' | 'sleep'

/** What the vault keeps for the spaces. */
export type SpaceVault = {
  [space in SpaceName]?: { audienceId: string; sealedAt: string }
} & {
  /** The audiences this user owns (the store keeps their keys here). */
  audiences?: Record<string, unknown>
}

export interface OpenSpaceDeps {
  space: SpaceName
  /** The signed-in user the store belongs to. */
  user: string
  readVault: () => SpaceVault | undefined
  updateVault: (
    change: (vault: SpaceVault) => SpaceVault | undefined,
  ) => Promise<unknown>
  /** Makes a new audience for the space (the first time only). */
  make: () => Promise<string>
  /** Sends a request to the API (`path` below `/api/v1`). */
  fetch?: (path: string, init?: RequestInit) => Promise<Response>
}

const send = (path: string, init?: RequestInit) =>
  fetch(`${apiOrigin}/api/v1${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
  })

/**
 * Where a kind of records is kept: the audience the vault names, or the
 * one the server recorded, or (the first time) a new one, recorded on the
 * server first so two devices starting at once end in the same place.
 */
export async function openSpace({
  space,
  user,
  readVault,
  updateVault,
  make,
  fetch: request = send,
}: OpenSpaceDeps): Promise<string> {
  const kept = readVault()?.[space]?.audienceId
  if (kept) return kept
  const read = await request(`/spaces/${space}`, {
    headers: { 'X-Expected-User': user },
  })
  if (!read.ok) throw new Error('Failed to read where the records are')
  let { audienceId } = (await read.json()) as { audienceId: string | null }
  if (!audienceId) {
    const made = await make()
    const recorded = await request(`/spaces/${space}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Expected-User': user },
      body: JSON.stringify({ audienceId: made }),
    })
    if (!recorded.ok) throw new Error('Failed to record where the records are')
    ;({ audienceId } = (await recorded.json()) as { audienceId: string })
  }
  // Only an audience of this user's own: the server cannot point the
  // records anywhere else.
  if (!readVault()?.audiences?.[audienceId])
    throw new Error('The records are in an audience this user does not own')
  const id = audienceId
  await updateVault((vault) => {
    if (vault[space]?.audienceId === id) return undefined
    return {
      ...vault,
      [space]: { audienceId: id, sealedAt: new Date().toISOString() },
    }
  })
  return id
}
