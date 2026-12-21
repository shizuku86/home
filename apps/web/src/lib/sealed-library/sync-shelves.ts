import type { Store } from '@shizuku86/e2ee'

import type { SealedBooks } from '../sealed-books'
import { syncFollowers } from '../follows/follows-api'
import { listPersonas } from '../personas/persona-accounts'
import { personaStore } from '../personas/persona-store'
import { putPublicShelf } from '../personas/public-shelf-copy'
import type { PersonaKeyring } from '../personas/persona-store'
import { writePublicShelves } from '../public-shelf'
import { shelfOf } from '../shelf/shelf-of'
import { shelfSettingsOf } from '../shelf/shelf-settings'
import type { LibraryVault, SyncOptions } from './library-vault'
import { syncAddedAccounts } from './sync-added-accounts'

/**
 * Writes every shelf others see once (4.9, A2-4, A3): this user's
 * followers', each added account's, then each public account's copy.
 * `incomplete`: something was left out, to be tried again later.
 */
export async function syncShelves({
  library,
  store,
  keyring,
  hasFollowersAudience,
  sharedSleep,
  sleepShare,
  options,
}: {
  /** The library, once it is open. */
  library: SealedBooks | undefined
  /** This user's own store. */
  store: Store
  keyring: PersonaKeyring
  hasFollowersAudience: boolean
  /** The sleep records followers see, if they see them. */
  sharedSleep: () => Promise<string | null>
  /** The sleep records as followers see them. */
  sleepShare: () => Promise<string>
  options: SyncOptions
}): Promise<{ incomplete: boolean }> {
  const { authUserId: user, readVault } = keyring
  const books =
    library &&
    (async () => {
      const all = await library.all()
      return options.books ? options.books(all) : all
    })
  // How each account shows its shelf: as about to be saved, or as kept.
  const kept = (readVault() as LibraryVault | undefined)?.shelfSettings
  const settingsOf = (persona: string) =>
    options.shelf?.[persona] ?? shelfSettingsOf(kept?.[persona])
  /** The shelf of `persona` (the main account's when left out), as text. */
  const shelfFor = (persona?: string) =>
    books &&
    (async () => shelfOf(await books(), persona, settingsOf(persona ?? user)))
  const main = await syncFollowers(
    store,
    hasFollowersAudience,
    shelfFor(),
    () => sharedSleep(),
  )
  // Then each added account's followers and shelf (A2-4).
  const added = await syncAddedAccounts({
    personas: Object.entries(
      (readVault()?.personas ?? {}) as Record<
        string,
        { followersAudience?: string; sleepShared?: boolean }
      >,
    ).map(([id, entry]) => ({
      id,
      hasAudience: Boolean(entry.followersAudience),
      sleep: options.sleep?.[id] ?? entry.sleepShared === true,
    })),
    sync: async (persona, hasAudience, sleep) =>
      syncFollowers(
        await personaStore(keyring, persona),
        hasAudience,
        shelfFor(persona),
        // Shared only when chosen for this account (A2-4c).
        sleep ? () => sleepShare() : async () => null,
        persona,
      ),
    required: options.required,
  })
  // Then each public account's copy, in plain text (A3). A sync that
  // narrows who sees a book must write them all before it is saved.
  const strict =
    options.books !== undefined ||
    options.required !== undefined ||
    options.shelf !== undefined
  let published = { incomplete: false }
  if (library) {
    const personas = await listPersonas().catch((cause: unknown) => {
      if (strict) throw cause
      return undefined
    })
    published = personas
      ? await writePublicShelves({
          user,
          personas,
          settings: settingsOf,
          read: async (fresh) => {
            const read = await library.snapshot(fresh)
            return {
              books: options.books ? options.books(read.books) : read.books,
              readAt: read.readAt,
            }
          },
          write: (persona, shelf, readAt) =>
            putPublicShelf(user, persona, shelf, readAt),
          strict,
        })
      : { incomplete: true }
  }
  return {
    incomplete: main.incomplete || added.incomplete || published.incomplete,
  }
}
