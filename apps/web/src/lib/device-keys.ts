// Keeping the unlocked account keys on this device (docs/e2ee-design.md
// 4.7). Only when the user chooses it: the secrets are encrypted with an
// AES-GCM key that WebCrypto creates as non-extractable and stores in
// IndexedDB, so the raw key never leaves the browser's key store. Code
// running in the page can still use it, so this does not protect against
// XSS or malicious code (A5); the settings page says so.
//
// Erasing (sign-out, or "stop keeping") never deletes the database: it
// empties the store and raises an erase count stored in the same store, in
// one transaction. A write compares that count, read at its start, with
// the count inside its own transaction. IndexedDB runs read-write
// transactions on one store one after another, across tabs too, so a write
// that began before any erase can never land after it.

const DATABASE = 'shizuku86-e2ee'
const STORE = 'device'
const WRAPPING_KEY = 'wrapping-key'
const ERASURES = 'erasures'

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function open(): Promise<IDBDatabase> {
  const req = indexedDB.open(DATABASE, 1)
  req.onupgradeneeded = () => req.result.createObjectStore(STORE)
  const db = await request(req)
  db.onversionchange = () => db.close()
  return db
}

/**
 * Runs `run` in one transaction and resolves only once the transaction has
 * committed; an abort or error rejects, so a reported success is real.
 */
async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await open()
  try {
    const transaction = db.transaction(STORE, mode)
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('transaction aborted'))
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('transaction failed'))
    })
    // Keep a rejection from `done` from going unhandled if `run` throws.
    done.catch(() => undefined)
    let result: T
    try {
      result = await run(transaction.objectStore(STORE))
    } catch (cause) {
      try {
        transaction.abort()
      } catch {
        // Already finished.
      }
      throw cause
    }
    await done
    return result
  } finally {
    db.close()
  }
}

async function erasureCount(store: IDBObjectStore): Promise<number> {
  return ((await request(store.get(ERASURES))) as number | undefined) ?? 0
}

function storedWrappingKey(store: IDBObjectStore) {
  return request(store.get(WRAPPING_KEY) as IDBRequest<CryptoKey | undefined>)
}

/**
 * The wrapping key, created on first use. Undefined when an erase happened
 * since `startedAt`. Creation re-checks inside one read-write transaction,
 * so two tabs creating it at once both end up with the same, stored key,
 * and a key is never stored after an erase that came first.
 */
async function wrappingKey(startedAt: number): Promise<CryptoKey | undefined> {
  const existing = await withStore('readonly', storedWrappingKey)
  if (existing) return existing
  const candidate = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // not extractable
    ['encrypt', 'decrypt'],
  )
  return withStore('readwrite', async (store) => {
    if ((await erasureCount(store)) !== startedAt) return undefined
    const stored = await storedWrappingKey(store)
    if (stored) return stored
    await request(store.put(candidate, WRAPPING_KEY))
    return candidate
  })
}

type Held = { iv: Uint8Array; ciphertext: ArrayBuffer }

/**
 * Keeps the encoded secrets for this auth user on this device. The write is
 * dropped when an erase happened since this call started (in any tab), or
 * when `stillCurrent` (checked synchronously inside the write transaction)
 * says the sign-in it was for has ended. Returns whether it was written.
 */
export async function holdKeys(
  authUserId: string,
  secrets: Uint8Array,
  stillCurrent: () => boolean,
): Promise<boolean> {
  const startedAt = await withStore('readonly', erasureCount)
  const key = await wrappingKey(startedAt)
  if (!key) return false
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: new TextEncoder().encode(authUserId),
    },
    key,
    // A copy backed by a plain ArrayBuffer, as WebCrypto requires.
    new Uint8Array(secrets),
  )
  return withStore('readwrite', async (store) => {
    const now = await erasureCount(store)
    if (now !== startedAt || !stillCurrent()) return false
    await request(
      store.put({ iv, ciphertext } satisfies Held, `user:${authUserId}`),
    )
    return true
  })
}

/** The kept secrets, or undefined when this device does not keep them. */
export async function loadHeldKeys(
  authUserId: string,
): Promise<Uint8Array | undefined> {
  try {
    const held = await withStore('readonly', (store) =>
      request(store.get(`user:${authUserId}`) as IDBRequest<Held | undefined>),
    )
    if (!held) return undefined
    // Reading never creates a wrapping key.
    const key = await withStore('readonly', storedWrappingKey)
    if (!key) return undefined
    return new Uint8Array(
      await crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: new Uint8Array(held.iv),
          additionalData: new TextEncoder().encode(authUserId),
        },
        key,
        held.ciphertext,
      ),
    )
  } catch {
    return undefined
  }
}

export async function isHoldingKeys(authUserId: string): Promise<boolean> {
  try {
    return (
      (await withStore('readonly', (store) =>
        request(store.count(`user:${authUserId}`)),
      )) > 0
    )
  } catch {
    return false
  }
}

/**
 * Stops keeping one user's keys; the wrapping key stays for others. Throws
 * when the removal did not commit, so the page does not claim it did.
 */
export async function releaseHeldKeys(authUserId: string) {
  await withStore('readwrite', async (store) => {
    const count = await erasureCount(store)
    await request(store.delete(`user:${authUserId}`))
    await request(store.put(count + 1, ERASURES))
  })
}

/**
 * Removes every kept key and the wrapping key (sign-out), in one committed
 * transaction that also raises the erase count. It works while other tabs
 * have the database open. Returns false when it did not commit.
 */
export async function forgetDeviceKeys(): Promise<boolean> {
  try {
    await withStore('readwrite', async (store) => {
      const count = await erasureCount(store)
      await request(store.clear())
      await request(store.put(count + 1, ERASURES))
    })
    return true
  } catch {
    return false
  }
}
