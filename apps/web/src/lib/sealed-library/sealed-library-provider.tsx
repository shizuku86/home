import { useCallback, useMemo, useRef } from 'react'
import type { Store } from '@shizuku86/e2ee'
import { useKeyring } from '../keys/keyring-context'
import { libraryRoute } from '../library-route'
import { createSealedBooks } from '../sealed-books'
import { useSealedSpace } from '../sealed-space/use-sealed-space'
import { sleepShareOf, SHARED_SLEEPS } from '../shared-sleep'
import { shelfOf } from '../shelf/shelf-of'
import type { Shelf } from '../shelf/shelf-book'
import { shelfSettingsOf } from '../shelf/shelf-settings'
import type { ShelfSettings } from '../shelf/shelf-settings'
import { changeAccountSleep } from '../shown-to'
import { sleepRequest, sleepRoute } from '../sleep/sleep-route'
import { loadSleepSettings } from '../sleep/sleep-settings'
import type { SleepRecord } from '../sleep/sleep-types'
import type { Visibility } from '../books/stored-book'
import { accountSleepChange } from './account-sleep-change'
import { changeShelfSettings } from './change-shelf-settings'
import { shelfSettingsChange } from './shelf-settings-change'
import { catalog } from './catalog-request'
import type { LibraryVault, SyncOptions } from './library-vault'
import { SealedLibraryContext } from './sealed-library-context'
import { syncShelves } from './sync-shelves'
import { useShelfSync } from './use-shelf-sync'
import { visibilityChange } from './visibility-change'

// The library, kept encrypted (docs/e2ee-design.md stage 4) and opened
// with the user's keys, and what is shared of it: the followers' shelves,
// the added accounts' and the public copies (4.9, A2-4, A3).

export function SealedLibraryProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const keyring = useKeyring()
  const vault = keyring.vault as LibraryVault | undefined

  const defaultVisibility = vault?.libraryDefaults?.visibility ?? 'private'
  // Read when a book is added, so the library need not be built again.
  const defaultRef = useRef(defaultVisibility)
  defaultRef.current = defaultVisibility
  const build = useCallback(
    (store: Store, audienceId: string) =>
      createSealedBooks({
        store: store,
        audienceId,
        catalog,
        defaultVisibility: () => defaultRef.current,
      }),
    [],
  )
  const engine = useSealedSpace({
    space: 'library',
    route: libraryRoute,
    // The books are this user's private audience (it existed before).
    make: (store) => store.privateAudience(),
    build,
  })

  // The shelf followers see (4.9): synced when the library opens, and a
  // moment after it changes (one write for a burst of edits).
  const fullStore = keyring.store
  const hasFollowersAudience = Boolean(
    (keyring.vault as { followersAudience?: string } | undefined)
      ?.followersAudience,
  )
  const sleepVisibility = vault?.sleepSharing?.visibility ?? 'private'
  // Read by the sync when it runs, so a change is sent at once.
  const sleepRef = useRef(sleepVisibility)
  sleepRef.current = sleepVisibility
  const sharedSleep = useCallback(async () => {
    if (sleepRef.current !== 'public') return null
    return sleepShare()
  }, [])
  /** The sleep records as followers see them (this user's own store). */
  const sleepShare = useCallback(async () => {
    const [records, settings, marks] = await Promise.all([
      sleepRequest<SleepRecord[]>(`?limit=${SHARED_SLEEPS}`),
      loadSleepSettings(),
      sleepRoute.open().then((sleep) => sleep.nightMarks()),
    ])
    return sleepShareOf(records, settings.dayStartHour, marks)
  }, [])
  const storeUser = keyring.authUserId
  const { readVault, updateVault, currentUnlock } = keyring
  // The sleep records are shared even before the library is encrypted.
  const sync = useMemo(
    () =>
      fullStore && storeUser
        ? (options: SyncOptions) =>
            syncShelves({
              library: engine,
              store: fullStore,
              keyring: {
                authUserId: storeUser,
                readVault,
                updateVault,
                currentUnlock,
              },
              hasFollowersAudience,
              sharedSleep,
              sleepShare,
              options,
            })
        : undefined,
    [
      engine,
      fullStore,
      storeUser,
      hasFollowersAudience,
      sharedSleep,
      sleepShare,
      readVault,
      updateVault,
      currentUnlock,
    ],
  )
  const syncShelf = useShelfSync(sync)

  const setDefaultVisibility = useCallback(
    async (visibility: Visibility) => {
      await keyring.updateVault(visibilityChange('libraryDefaults', visibility))
    },
    [keyring],
  )
  const setSleepVisibility = useCallback(
    async (visibility: Visibility) => {
      await keyring.updateVault(visibilityChange('sleepSharing', visibility))
      sleepRef.current = visibility
      // Made private: not done until followers can no longer read them.
      if (visibility === 'private') await syncShelf()
      else syncShelf().catch(() => undefined)
    },
    [keyring, syncShelf],
  )
  /**
   * Whether an added account's followers see the sleep records (A2-4c).
   * Taken away: the account's shelf is written without them first, and the
   * choice saved only then.
   */
  const setAccountSleep = useCallback(
    (persona: string, shared: boolean) =>
      changeAccountSleep({
        persona,
        shared,
        sync: syncShelf,
        save: (value) =>
          keyring.updateVault(accountSleepChange(persona, value)),
      }),
    [keyring, syncShelf],
  )
  const keptShelfSettings = vault?.shelfSettings
  const shelfSettings = useCallback(
    (persona: string) => shelfSettingsOf(keptShelfSettings?.[persona]),
    [keptShelfSettings],
  )
  const setShelfSettings = useCallback(
    async (persona: string, settings: ShelfSettings) => {
      if (!storeUser) throw new Error('not signed in')
      await changeShelfSettings({
        persona,
        user: storeUser,
        settings,
        current: shelfSettings(persona),
        sync: syncShelf,
        save: () => keyring.updateVault(shelfSettingsChange(persona, settings)),
      })
    },
    [keyring, storeUser, shelfSettings, syncShelf],
  )
  const ownShelf = useCallback(async () => {
    if (!engine || !storeUser) return undefined
    return JSON.parse(
      shelfOf(await engine.all(), undefined, shelfSettings(storeUser)),
    ) as Shelf
  }, [engine, storeUser, shelfSettings])

  const value = useMemo(
    () => ({
      syncShelf,
      defaultVisibility,
      setDefaultVisibility,
      ownShelf,
      shelfSettings,
      setShelfSettings,
      sleepVisibility,
      setSleepVisibility,
      setAccountSleep,
      canShare: Boolean(fullStore),
    }),
    [
      sleepVisibility,
      setSleepVisibility,
      setAccountSleep,
      fullStore,
      syncShelf,
      defaultVisibility,
      setDefaultVisibility,
      ownShelf,
      shelfSettings,
      setShelfSettings,
    ],
  )
  return (
    <SealedLibraryContext.Provider value={value}>
      {children}
    </SealedLibraryContext.Provider>
  )
}
