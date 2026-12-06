import { uuidBytes, uuidString } from './canonical'
import { accountId, checkPublicKeys, fromBase64, toBase64 } from './account'
import type { UnlockedAccount, WirePublicKey } from './account'
import {
  acceptAudienceKey,
  grantAudienceKey,
  verifyAudienceStatement,
} from './envelope'
import type { AudienceStatement, BundleSecrets } from './envelope'
import type { PinnedKey } from './invite'
import {
  checkAgainstIndex,
  decodeAudienceStatement,
  encodeAudienceStatement,
  itemRowHash,
  newAudienceKey,
  newId,
  openIndex,
  openItem,
  sealIndex,
  sealItem,
  signAudienceStatement,
} from './items'
import type { IndexEntry, ItemRow } from './items'
import { accountKeys, fingerprint } from './keys'
import { ItemState, KeyKind } from './schemas'
import { CryptoFormatError } from './sodium'
import type { Sodium } from './sodium'

// The encrypted store (docs/e2ee-design.md stage 3): audiences, items and
// the owner's signed index, over the HTTP API of apps/api/src/sealed.ts.
// It is independent of the page so the web app and a future iOS client use
// the same rules, and tests can run it against the real API.
//
// Trust: an audience statement is accepted only with the owner's signing
// key from this user's own keys or from a contact pinned in the vault;
// everything else the server returns is checked against it. Contacts are
// pinned the first time they are seen (`pinContact`, 4.0, 4.9).

type Vault = UnlockedAccount['vault']

/** What this user's vault keeps for the store. */
interface StoreVault extends Vault {
  /** Keys of the audiences this user owns, per epoch (3章). */
  audiences?: Record<string, { keys: Record<string, string> }>
  /** The audience only this user can read. */
  privateAudience?: string
  /** The audience of this user's accepted followers (4.9). */
  followersAudience?: string
  contacts?: Record<string, PinnedKey & { name: string }>
}

export interface StoreTransport {
  /** Sends one API request (`path` below `/api/v1`) and returns its status and JSON. */
  request: (
    path: string,
    init?: { method?: string; body?: unknown },
  ) => Promise<{ status: number; json: unknown }>
}

/** Remembers the highest versions this device has seen (8.5). */
export interface CheckpointStore {
  get: (key: string) => bigint
  raise: (key: string, value: bigint) => void
}

export interface StoreDeps {
  sodium: Sodium
  transport: StoreTransport
  authUserId: string
  /** The keys it signs and receives with: the user's, or a persona's. */
  secrets: Pick<BundleSecrets, 'signingSeed' | 'receivingSecretKey'>
  signingPublicKey: string
  readVault: () => Vault
  updateVault: (change: (vault: Vault) => Vault | undefined) => Promise<Vault>
  checkpoints: CheckpointStore
}

export class StoreError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

/** The stored state changed since it was read: read it again. */
export class StoreConflict extends StoreError {}

interface WireAudience {
  id: string
  ownerId: string
  ownerName: string
  version: string
  writeEpoch: string
  readableEpochs: string[]
  statement: string
  signature: string
  grants: { epoch: string; wrappedKey: string; signature: string }[]
  members: { memberId: string; epoch: string }[]
}

interface WireItem {
  id: string
  ownerId: string
  kind: number
  audienceId: string
  epoch: string
  version: string
  state: number
  contentId: string
  wrapNonce: string
  wrappedDataKey: string
  contentNonce: string
  ciphertext: string
}

interface WireIndex {
  epoch: string
  version: string
  nonce: string
  body: string
  signature: string
}

/** An audience whose statement checked out, with the keys this user holds. */
export interface Audience {
  id: string
  ownerId: string
  ownerName: string
  owned: boolean
  statement: AudienceStatement
  /** Audience keys by epoch: all for an owner, the granted ones for a member. */
  keys: Map<bigint, Uint8Array>
}

export interface StoredItem {
  id: string
  kind: number
  version: bigint
  state: number
  /** The content (JSON text); empty for a tombstone. */
  json: string
}

/** One item to write (see `writeItems`). */
export interface ItemWrite {
  kind: ItemRow['kind']
  /** Omitted for a new item. */
  id?: string
  /** The content; undefined writes the item's tombstone. */
  json?: string
  /**
   * The version this write replaces (0 for an item that must not exist
   * yet); StoreConflict when it is not the stored one.
   */
  expectedVersion?: bigint
}

/** The most items one request writes (`MAX_BATCH` of the API). */
export const MAX_WRITE_BATCH = 20

export interface AudienceContent {
  items: StoredItem[]
  /**
   * What did not match the owner's signed index (8.5): rows the server held
   * back, served in another version, or added. Mismatched and unlisted rows
   * are left out of `items`.
   */
  problems: { missing: string[]; mismatched: string[]; unlisted: string[] }
  /**
   * The newest epoch read and its index version: what the content was read
   * at, so the server can tell a copy made from it is not out of date (the
   * version goes up with every write). Absent if no epoch was readable.
   */
  latestIndex?: { epoch: string; version: string }
}

export function createStore(deps: StoreDeps) {
  const { sodium, transport, authUserId } = deps
  const me = accountId(sodium, authUserId)
  const own = accountKeys(
    sodium,
    deps.secrets.signingSeed,
    deps.secrets.receivingSecretKey,
  )

  async function call<T>(
    path: string,
    init?: { method?: string; body?: unknown },
  ): Promise<T> {
    const response = await transport.request(path, init)
    if (response.status === 409)
      throw new StoreConflict('the stored state changed', 409)
    if (response.status >= 400)
      throw new StoreError(
        `request failed (${response.status})`,
        response.status,
      )
    return response.json as T
  }

  const vault = () => deps.readVault() as StoreVault

  /** The owner's signing key this user trusts, or undefined. */
  function trustedOwnerKey(ownerId: string): Uint8Array | undefined {
    if (ownerId === authUserId) return own.signingPublicKey
    const pinned = vault().contacts?.[ownerId]
    return pinned ? fromBase64(sodium, pinned.signingPublicKey, 32) : undefined
  }

  function checkpointKey(kind: string, ...parts: string[]) {
    return `${kind}:${authUserId}:${parts.join(':')}`
  }

  /** Verifies an audience as served; undefined when its owner is not trusted. */
  function verify(wire: WireAudience): Audience | undefined {
    const ownerKey = trustedOwnerKey(wire.ownerId)
    if (!ownerKey) return undefined
    const statement = decodeAudienceStatement(
      fromBase64(sodium, wire.statement),
    )
    const minVersion = deps.checkpoints.get(checkpointKey('audience', wire.id))
    const signature = fromBase64(sodium, wire.signature, 64)
    verifyAudienceStatement(sodium, statement, signature, ownerKey, minVersion)
    // The plain columns the server uses must say what the owner signed.
    if (
      uuidString(statement.audienceId) !== wire.id ||
      !sameBytes(statement.ownerId, accountId(sodium, wire.ownerId)) ||
      statement.version !== BigInt(wire.version) ||
      statement.writeEpoch !== BigInt(wire.writeEpoch) ||
      [...statement.readableEpochs].sort().join(',') !==
        wire.readableEpochs.map(BigInt).sort().join(',')
    )
      throw new CryptoFormatError('audience row does not match its statement')
    deps.checkpoints.raise(
      checkpointKey('audience', wire.id),
      statement.version,
    )
    const owned = wire.ownerId === authUserId
    const keys = new Map<bigint, Uint8Array>()
    if (owned) {
      for (const [epoch, key] of Object.entries(
        vault().audiences?.[wire.id]?.keys ?? {},
      ))
        keys.set(BigInt(epoch), fromBase64(sodium, key, 32))
    } else {
      for (const grant of wire.grants) {
        const epoch = BigInt(grant.epoch)
        if (!statement.readableEpochs.includes(epoch)) continue
        keys.set(
          epoch,
          acceptAudienceKey(
            sodium,
            {
              audienceId: statement.audienceId,
              ownerId: statement.ownerId,
              ownerSigningPublicKey: ownerKey,
              epoch,
              recipientId: me,
              recipientReceivingPublicKey: own.receivingPublicKey,
            },
            {
              wrapped: fromBase64(sodium, grant.wrappedKey),
              signature: fromBase64(sodium, grant.signature, 64),
            },
            own.receivingSecretKey,
            { statement, signature, minVersion },
          ),
        )
      }
    }
    return {
      id: wire.id,
      ownerId: wire.ownerId,
      ownerName: wire.ownerName,
      owned,
      statement,
      keys,
    }
  }

  async function fetchAudiences() {
    const { audiences } = await call<{ audiences: WireAudience[] }>(
      '/audiences',
    )
    return audiences
  }

  /** Audiences this user owns or shares in, whose owner they trust. */
  async function listAudiences(): Promise<Audience[]> {
    return (await fetchAudiences())
      .map(verify)
      .filter((audience): audience is Audience => audience !== undefined)
  }

  async function trustedAudience(id: string): Promise<Audience> {
    const wire = (await fetchAudiences()).find((item) => item.id === id)
    const verified = wire && verify(wire)
    if (!verified)
      throw new StoreError('audience not found or not trusted', 404)
    return verified
  }

  function statementFor(
    audienceId: Uint8Array,
    version: bigint,
    memberList: AudienceStatement['members'],
  ): AudienceStatement {
    return {
      audienceId,
      ownerId: me,
      ownerSigningFingerprint: fingerprint(
        sodium,
        KeyKind.signing,
        own.signingPublicKey,
      ),
      version,
      writeEpoch: 1n,
      readableEpochs: [1n],
      members: memberList,
    }
  }

  function wireStatement(statement: AudienceStatement) {
    return {
      version: statement.version.toString(),
      writeEpoch: statement.writeEpoch.toString(),
      readableEpochs: statement.readableEpochs.map(String),
      statement: toBase64(sodium, encodeAudienceStatement(statement)),
      signature: toBase64(
        sodium,
        signAudienceStatement(
          sodium,
          statement,
          own.signingPublicKey,
          own.signingSecretKey,
        ),
      ),
    }
  }

  /**
   * Creates an audience with no members. The key goes into the vault first
   * (A.5), so a failure after it never leaves data nobody can read.
   */
  async function createAudience(): Promise<string> {
    const idBytes = newId(sodium)
    const id = uuidString(idBytes)
    const key = newAudienceKey(sodium)
    await deps.updateVault((current) => {
      const v = current as StoreVault
      v.audiences = {
        ...v.audiences,
        [id]: { keys: { '1': toBase64(sodium, key) } },
      }
      return v
    })
    await call('/audiences', {
      method: 'POST',
      body: { id, ...wireStatement(statementFor(idBytes, 1n, [])) },
    })
    deps.checkpoints.raise(checkpointKey('audience', id), 1n)
    return id
  }

  /** The audience only this user reads, created on first use. */
  async function privateAudience(): Promise<string> {
    const known = vault().privateAudience
    if (known) return known
    const id = await createAudience()
    await deps.updateVault((current) => {
      const v = current as StoreVault
      if (v.privateAudience) return undefined
      v.privateAudience = id
      return v
    })
    return vault().privateAudience ?? id
  }

  /** The audience of this user's followers, created on first use (4.9). */
  async function followersAudience(): Promise<string> {
    const known = vault().followersAudience
    if (known) return known
    const id = await createAudience()
    await deps.updateVault((current) => {
      const v = current as StoreVault
      if (v.followersAudience) return undefined
      v.followersAudience = id
      return v
    })
    return vault().followersAudience ?? id
  }

  /**
   * Keeps `authUserId`'s public keys as they are first seen (4.0: trust on
   * first use), after checking their self-signed certificate. A key that
   * differs from the kept one is refused (4.3): nothing is shared with, or
   * read from, that person until the keys are sorted out.
   */
  async function pinContact(
    personId: string,
    name: string,
    key: WirePublicKey,
  ) {
    if (personId === deps.authUserId)
      throw new StoreError('that is this user', 400)
    checkPublicKeys(sodium, accountId(sodium, personId), key)
    const kept = vault().contacts?.[personId]
    if (kept) {
      if (
        kept.signingPublicKey !== key.signingPublicKey ||
        kept.receivingPublicKey !== key.receivingPublicKey
      )
        throw new StoreError('this person’s keys changed', 409)
      return
    }
    await deps.updateVault((current) => {
      const v = current as StoreVault
      if (v.contacts?.[personId]) return undefined
      v.contacts = {
        ...v.contacts,
        [personId]: {
          name,
          keyVersion: key.keyVersion,
          signingPublicKey: key.signingPublicKey,
          receivingPublicKey: key.receivingPublicKey,
        },
      }
      return v
    })
    const now = vault().contacts?.[personId]
    if (now?.signingPublicKey !== key.signingPublicKey)
      throw new StoreError('this person’s keys changed', 409)
  }

  /**
   * The pinned people of an owned audience: `listed` in the signed
   * statement, and `granted` when the server holds their key for every
   * readable epoch. Either can be missing after a failed or interrupted
   * write, or after the server took grants back (4.9).
   */
  async function members(audienceId: string) {
    const wire = (await fetchAudiences()).find((item) => item.id === audienceId)
    const target = wire && verify(wire)
    if (!wire || !target)
      throw new StoreError('audience not found or not trusted', 404)
    if (!target.owned) throw new StoreError('only the owner lists members', 403)
    const epochs = target.statement.readableEpochs.map(String)
    return Object.keys(vault().contacts ?? {})
      .map((personId) => {
        const memberId = accountId(sodium, personId)
        const held = new Set(
          wire.members
            .filter((m) => m.memberId === personId)
            .map((m) => m.epoch),
        )
        return {
          id: personId,
          listed: target.statement.members.some((m) =>
            sameBytes(m.userId, memberId),
          ),
          granted: epochs.every((epoch) => held.has(epoch)),
        }
      })
      .filter((m) => m.listed || m.granted)
  }

  /**
   * Drops a member from the signed statement. The server has already
   * taken back their grants when the follow ended (4.9); the audience key
   * is not replaced (4.6 event 2 is not done here, see 4.9).
   */
  async function removeMember(audienceId: string, personId: string) {
    const target = await trustedAudience(audienceId)
    if (!target.owned)
      throw new StoreError('only the owner removes members', 403)
    const memberId = accountId(sodium, personId)
    const others = target.statement.members.filter(
      (m) => !sameBytes(m.userId, memberId),
    )
    if (others.length === target.statement.members.length) return
    const statement: AudienceStatement = {
      ...target.statement,
      version: target.statement.version + 1n,
      members: others,
    }
    await call(`/audiences/${audienceId}`, {
      method: 'PUT',
      body: {
        expectedVersion: target.statement.version.toString(),
        ...wireStatement(statement),
      },
    })
    deps.checkpoints.raise(
      checkpointKey('audience', audienceId),
      statement.version,
    )
  }

  function rowFromWire(row: WireItem): ItemRow {
    return {
      itemId: uuidBytes(row.id),
      ownerId: accountId(sodium, row.ownerId),
      kind: row.kind as ItemRow['kind'],
      state: row.state as ItemRow['state'],
      audienceId: uuidBytes(row.audienceId),
      epoch: BigInt(row.epoch),
      version: BigInt(row.version),
      contentId: fromBase64(sodium, row.contentId, 16),
      wrapNonce: fromBase64(sodium, row.wrapNonce, 24),
      wrappedDataKey: fromBase64(sodium, row.wrappedDataKey, 48),
      contentNonce: fromBase64(sodium, row.contentNonce, 24),
      ciphertext: fromBase64(sodium, row.ciphertext),
    }
  }

  /** Reads and checks one epoch: its signed index and its rows. */
  function readEpoch(
    target: Audience,
    epoch: bigint,
    content: { indexes: WireIndex[]; items: WireItem[] },
  ) {
    const key = target.keys.get(epoch)
    const ownerKey = trustedOwnerKey(target.ownerId)
    if (!key || !ownerKey) return undefined
    const wireIndex = content.indexes.find((i) => BigInt(i.epoch) === epoch)
    const rows = content.items
      .filter((row) => BigInt(row.epoch) === epoch)
      .map(rowFromWire)
    const checkpoint = checkpointKey('index', target.id, String(epoch))
    const seen = deps.checkpoints.get(checkpoint)
    let entries: IndexEntry[] = []
    let indexVersion = 0n
    if (wireIndex) {
      indexVersion = BigInt(wireIndex.version)
      entries = openIndex(
        sodium,
        key,
        ownerKey,
        {
          ownerId: target.statement.ownerId,
          audienceId: target.statement.audienceId,
          epoch,
          indexVersion,
        },
        seen,
        {
          nonce: fromBase64(sodium, wireIndex.nonce, 24),
          ciphertext: fromBase64(sodium, wireIndex.body),
          signature: fromBase64(sodium, wireIndex.signature, 64),
        },
      )
      deps.checkpoints.raise(checkpoint, indexVersion)
    } else if (seen > 0n) {
      throw new CryptoFormatError('index rolled back')
    }
    for (const row of rows)
      if (!sameBytes(row.ownerId, target.statement.ownerId))
        throw new CryptoFormatError('item names another owner')
    return { key, rows, entries, indexVersion }
  }

  /**
   * The items of an audience, checked against the owner's signed index.
   * `verified`, an audience `listAudiences` just gave, saves fetching and
   * checking the list again.
   */
  async function readAudience(
    audienceId: string,
    verified?: Audience,
  ): Promise<AudienceContent> {
    const target =
      verified?.id === audienceId ? verified : await trustedAudience(audienceId)
    const content = await call<{ indexes: WireIndex[]; items: WireItem[] }>(
      `/audiences/${audienceId}/content`,
    )
    const result: AudienceContent = {
      items: [],
      problems: { missing: [], mismatched: [], unlisted: [] },
    }
    for (const epoch of target.statement.readableEpochs) {
      const read = readEpoch(target, epoch, content)
      if (!read) continue
      if (!result.latestIndex || BigInt(result.latestIndex.epoch) < epoch)
        result.latestIndex = {
          epoch: String(epoch),
          version: String(read.indexVersion),
        }
      const problems = checkAgainstIndex(sodium, read.entries, read.rows)
      const bad = new Set(
        [...problems.mismatched, ...problems.unlisted].map(uuidString),
      )
      result.problems.missing.push(...problems.missing.map(uuidString))
      result.problems.mismatched.push(...problems.mismatched.map(uuidString))
      result.problems.unlisted.push(...problems.unlisted.map(uuidString))
      for (const row of read.rows) {
        const id = uuidString(row.itemId)
        if (bad.has(id)) continue
        result.items.push({
          id,
          kind: row.kind,
          version: row.version,
          state: row.state,
          json: openItem(sodium, read.key, row),
        })
      }
    }
    return result
  }

  /**
   * Writes one item of an audience this user owns: a new item (no `id`),
   * a new version of a live item, or its tombstone (`json` undefined). The
   * item and the audience's index change together. Throws StoreConflict
   * when either changed since it was read.
   */
  async function writeItem(input: ItemWrite & { audienceId: string }) {
    const [id] = await writeItems(input.audienceId, [input])
    return id as string
  }

  /**
   * Writes items of one audience this user owns, `MAX_WRITE_BATCH` at a
   * time: each group and the audience's index change together, or not at
   * all. Returns the item IDs in order. Throws StoreConflict when the index
   * or an item changed since it was read, or an item is not at its
   * `expectedVersion`; groups written before that stay written.
   */
  async function writeItems(
    audienceId: string,
    writes: ItemWrite[],
  ): Promise<string[]> {
    const ids = writes.map((w) => w.id ?? uuidString(newId(sodium)))
    if (new Set(ids).size !== ids.length)
      throw new StoreError('an item is written twice', 400)
    const target = await trustedAudience(audienceId)
    if (!target.owned) throw new StoreError('only the owner writes', 403)
    for (let start = 0; start < writes.length; start += MAX_WRITE_BATCH) {
      await writeGroup(
        target,
        writes.slice(start, start + MAX_WRITE_BATCH),
        ids.slice(start, start + MAX_WRITE_BATCH),
      )
    }
    return ids
  }

  async function writeGroup(
    target: Audience,
    writes: ItemWrite[],
    ids: string[],
  ) {
    const epoch = target.statement.writeEpoch
    const content = await call<{ indexes: WireIndex[]; items: WireItem[] }>(
      `/audiences/${target.id}/content?only=${ids.join(',')}`,
    )
    const read = readEpoch(target, epoch, content)
    if (!read) throw new StoreError('the audience key is missing')
    let entries = read.entries
    const items = writes.map((input, i) => {
      const itemId = ids[i] as string
      const idBytes = uuidBytes(itemId)
      const entry = read.entries.find((e) => sameBytes(e.itemId, idBytes))
      const current = read.rows.find((row) => sameBytes(row.itemId, idBytes))
      // Write from the version the owner's own index lists, never from an
      // unlisted or altered row.
      if (
        entry &&
        (!current ||
          current.version !== entry.itemVersion ||
          !sameBytes(itemRowHash(sodium, current), entry.rowHash))
      )
        throw new CryptoFormatError('stored item does not match the index')
      if (!entry && input.id && input.expectedVersion === undefined)
        throw new StoreError('item not found', 404)
      if (
        input.expectedVersion !== undefined &&
        input.expectedVersion !== (entry?.itemVersion ?? 0n)
      )
        throw new StoreConflict('the item changed since it was read', 409)
      if (entry?.state === ItemState.deleted)
        throw new StoreError('a deleted item stays deleted', 409)
      const version = (entry?.itemVersion ?? 0n) + 1n
      const row = sealItem(
        sodium,
        read.key,
        {
          itemId: idBytes,
          ownerId: me,
          kind: input.kind,
          state: input.json === undefined ? ItemState.deleted : ItemState.live,
          audienceId: target.statement.audienceId,
          epoch,
          version,
        },
        input.json ?? '',
      )
      entries = [
        ...entries.filter((e) => !sameBytes(e.itemId, idBytes)),
        {
          itemId: idBytes,
          itemVersion: version,
          state: row.state,
          rowHash: itemRowHash(sodium, row),
        },
      ]
      return {
        id: itemId,
        expectedVersion: (version - 1n).toString(),
        item: {
          kind: row.kind,
          audienceId: target.id,
          epoch: epoch.toString(),
          version: version.toString(),
          state: row.state,
          contentId: toBase64(sodium, row.contentId),
          wrapNonce: toBase64(sodium, row.wrapNonce),
          wrappedDataKey: toBase64(sodium, row.wrappedDataKey),
          contentNonce: toBase64(sodium, row.contentNonce),
          ciphertext: toBase64(sodium, row.ciphertext),
        },
      }
    })
    const indexVersion = read.indexVersion + 1n
    const index = sealIndex(
      sodium,
      read.key,
      own.signingSecretKey,
      {
        ownerId: me,
        audienceId: target.statement.audienceId,
        epoch,
        indexVersion,
      },
      entries,
    )
    await call('/sealed-items', {
      method: 'PUT',
      body: {
        items,
        index: {
          epoch: epoch.toString(),
          expectedVersion: read.indexVersion.toString(),
          version: indexVersion.toString(),
          nonce: toBase64(sodium, index.nonce),
          body: toBase64(sodium, index.ciphertext),
          signature: toBase64(sodium, index.signature),
        },
      },
    })
    deps.checkpoints.raise(
      checkpointKey('index', target.id, String(epoch)),
      indexVersion,
    )
  }

  /**
   * Adds a verified contact to an audience this user owns (4.6 event 1):
   * the new statement lists them with their pinned keys, then they receive
   * the key of every readable epoch. They can read everything already in
   * the audience.
   */
  async function addMember(audienceId: string, contactAuthUserId: string) {
    const target = await trustedAudience(audienceId)
    if (!target.owned) throw new StoreError('only the owner adds members', 403)
    const contact = vault().contacts?.[contactAuthUserId]
    if (!contact) throw new StoreError('pin this person first', 400)
    const memberId = accountId(sodium, contactAuthUserId)
    const signingPublicKey = fromBase64(sodium, contact.signingPublicKey, 32)
    const receivingPublicKey = fromBase64(
      sodium,
      contact.receivingPublicKey,
      32,
    )
    const member = {
      userId: memberId,
      signingFingerprint: fingerprint(
        sodium,
        KeyKind.signing,
        signingPublicKey,
      ),
      receivingFingerprint: fingerprint(
        sodium,
        KeyKind.receiving,
        receivingPublicKey,
      ),
    }
    const others = target.statement.members.filter(
      (m) => !sameBytes(m.userId, memberId),
    )
    // Already listed with these keys (a grant is being sent again): the
    // signed statement stays as it is.
    const listed = target.statement.members.some(
      (m) =>
        sameBytes(m.userId, memberId) &&
        sameBytes(m.signingFingerprint, member.signingFingerprint) &&
        sameBytes(m.receivingFingerprint, member.receivingFingerprint),
    )
    const statement: AudienceStatement = listed
      ? target.statement
      : {
          ...target.statement,
          version: target.statement.version + 1n,
          members: [...others, member],
        }
    if (!listed) {
      await call(`/audiences/${audienceId}`, {
        method: 'PUT',
        body: {
          expectedVersion: target.statement.version.toString(),
          ...wireStatement(statement),
        },
      })
      deps.checkpoints.raise(
        checkpointKey('audience', audienceId),
        statement.version,
      )
    }
    for (const epoch of statement.readableEpochs) {
      const key = target.keys.get(epoch)
      if (!key) throw new StoreError('the audience key is missing')
      const grant = grantAudienceKey(
        sodium,
        {
          audienceId: statement.audienceId,
          ownerId: me,
          ownerSigningPublicKey: own.signingPublicKey,
          epoch,
          recipientId: memberId,
          recipientReceivingPublicKey: receivingPublicKey,
        },
        key,
        own.signingSecretKey,
      )
      await call(
        `/audiences/${audienceId}/grants/${epoch}/${encodeURIComponent(contactAuthUserId)}`,
        {
          method: 'PUT',
          body: {
            wrappedKey: toBase64(sodium, grant.wrapped),
            signature: toBase64(sodium, grant.signature),
          },
        },
      )
    }
  }

  return {
    listAudiences,
    createAudience,
    privateAudience,
    followersAudience,
    readAudience,
    writeItem,
    writeItems,
    addMember,
    removeMember,
    members,
    pinContact,
  }
}

export type Store = ReturnType<typeof createStore>

function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a[i]! ^ b[i]!
  return difference === 0
}
