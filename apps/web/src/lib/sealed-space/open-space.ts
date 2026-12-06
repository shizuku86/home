import { apiOrigin } from '../auth-client'

/** The kinds of records, each kept in an audience of its own. */
export type SpaceName = 'library' | 'items' | 'food' | 'sleep'

/** What the vault keeps for the spaces. */
export type SpaceVault = {
  [space in SpaceName]?: { audienceId: string; sealedAt: string }
} & {
  /** The audiences this user owns (the store keeps their keys here). */
  audiences?: Record<string, unknown>
  /**
   * The audience made for a space the server has not recorded yet: used
   * again when recording it failed, so no second one is made.
   */
  pendingSpaces?: { [space in SpaceName]?: string }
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

/** The openings under way in this tab: one per user and space. */
const opening = new Map<string, Promise<string>>()

/**
 * Where a kind of records is kept: the audience the vault names, or the
 * one the server recorded, or (the first time) a new one, recorded on the
 * server first so two devices starting at once end in the same place.
 * Opening the same space again while it is under way waits for that one.
 */
export function openSpace(deps: OpenSpaceDeps): Promise<string> {
  const kept = deps.readVault()?.[deps.space]?.audienceId
  if (kept) return Promise.resolve(kept)
  const key = `${deps.user}
${deps.space}`
  const under = opening.get(key)
  if (under) return under
  const started = find(deps).finally(() => opening.delete(key))
  opening.set(key, started)
  return started
}

async function find({
  space,
  user,
  readVault,
  updateVault,
  make,
  fetch: request = send,
}: OpenSpaceDeps): Promise<string> {
  const read = await request(`/spaces/${space}`, {
    headers: { 'X-Expected-User': user },
  })
  if (!read.ok) throw new Error('Failed to read where the records are')
  let { audienceId } = (await read.json()) as { audienceId: string | null }
  if (!audienceId) {
    const made = await pending({ space, readVault, updateVault, make })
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
    const { [space]: _done, ...stillPending } = vault.pendingSpaces ?? {}
    if (vault[space]?.audienceId === id && !_done) return undefined
    return {
      ...vault,
      [space]: { audienceId: id, sealedAt: new Date().toISOString() },
      pendingSpaces: stillPending,
    }
  })
  return id
}

/**
 * The audience made for the space and not recorded yet; made (and kept in
 * the vault) the first time. Another tab that made one first wins.
 */
async function pending({
  space,
  readVault,
  updateVault,
  make,
}: Pick<OpenSpaceDeps, 'space' | 'readVault' | 'updateVault' | 'make'>) {
  const usable = (vault: SpaceVault | undefined) => {
    const id = vault?.pendingSpaces?.[space]
    return id && vault.audiences?.[id] ? id : undefined
  }
  const known = usable(readVault())
  if (known) return known
  const made = await make()
  await updateVault((vault) =>
    usable(vault)
      ? undefined
      : {
          ...vault,
          pendingSpaces: { ...vault.pendingSpaces, [space]: made },
        },
  )
  return usable(readVault()) ?? made
}
