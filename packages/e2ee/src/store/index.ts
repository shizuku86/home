import type { WirePublicKey } from '../account'
import { addMember } from './add-member'
import { listAudiences } from './audiences'
import { createAudience, keptAudience } from './create-audience'
import { listMembers } from './list-members'
import { pinContact } from './pin-contact'
import { readAudience } from './read-audience'
import { removeMember } from './remove-member'
import { createStoreContext } from './store-context'
import type { Audience, ItemWrite, StoreDeps } from './store-types'
import { writeItems } from './write-items'

// The encrypted store (docs/e2ee-design.md stage 3): audiences, items and
// the owner's signed index, over the HTTP API of apps/api/src/sealed.ts.
// It is independent of the page so the web app and a future iOS client use
// the same rules, and tests can run it against the real API.
//
// Trust: an audience statement is accepted only with the owner's signing
// key from this user's own keys or from a contact pinned in the vault;
// everything else the server returns is checked against it. Contacts are
// pinned the first time they are seen (`pinContact`, 4.0, 4.9).

export { StoreError } from './store-error'
export { StoreConflict } from './store-conflict'
export { MAX_WRITE_BATCH } from './write-items'
export type {
  Audience,
  AudienceContent,
  CheckpointStore,
  ItemWrite,
  StoredItem,
  StoreDeps,
  StoreTransport,
} from './store-types'

export function createStore(deps: StoreDeps) {
  const ctx = createStoreContext(deps)
  return {
    listAudiences: () => listAudiences(ctx),
    createAudience: () => createAudience(ctx),
    /** The audience only this user reads, created on first use. */
    privateAudience: () => keptAudience(ctx, 'privateAudience'),
    /** The audience of this user's followers, created on first use (4.9). */
    followersAudience: () => keptAudience(ctx, 'followersAudience'),
    readAudience: (audienceId: string, verified?: Audience) =>
      readAudience(ctx, audienceId, verified),
    /**
     * Writes one item of an audience this user owns: a new item (no `id`),
     * a new version of a live item, or its tombstone (`json` undefined).
     * The item and the audience's index change together. Throws
     * StoreConflict when either changed since it was read.
     */
    writeItem: async (input: ItemWrite & { audienceId: string }) => {
      const [id] = await writeItems(ctx, input.audienceId, [input])
      return id as string
    },
    writeItems: (audienceId: string, writes: ItemWrite[]) =>
      writeItems(ctx, audienceId, writes),
    addMember: (audienceId: string, contactAuthUserId: string) =>
      addMember(ctx, audienceId, contactAuthUserId),
    removeMember: (audienceId: string, personId: string) =>
      removeMember(ctx, audienceId, personId),
    members: (audienceId: string) => listMembers(ctx, audienceId),
    pinContact: (personId: string, name: string, key: WirePublicKey) =>
      pinContact(ctx, personId, name, key),
    /**
     * Opens what was sealed to this user's receiving key (a sealed box,
     * crypto_box_seal), such as what came to the inbox; throws when it was
     * not sealed to it.
     */
    openSealed: (sealed: Uint8Array) =>
      ctx.sodium.crypto_box_seal_open(
        sealed,
        ctx.own.receivingPublicKey,
        ctx.own.receivingSecretKey,
      ),
  }
}

export type Store = ReturnType<typeof createStore>
