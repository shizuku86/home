// Keeping the unlocked account keys on this device (docs/e2ee-design.md
// 4.7). Only when the user chooses it: the secrets are encrypted with an
// AES-GCM key that WebCrypto creates as non-extractable and stores in
// IndexedDB, so the raw key never leaves the browser's key store. Code
// running in the page can still use it, so this does not protect against
// XSS or malicious code (A5); the settings page says so.

const DATABASE = 'shizuku86-e2ee'

/**
 * Raised the moment an erase starts, in this tab and (by broadcast) in the
 * others. A write that began before it is dropped, so keys can never be
 * written back after a sign-out erased them.
 */
let erasures = 0
const channel =
  typeof BroadcastChannel === 'undefined'
    ? undefined
    : new BroadcastChannel('shizuku86-e2ee')
if (channel) channel.onmessage = () => erasures++
const STORE = 'device'
const WRAPPING_KEY = 'wrapping-key'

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
  // Another tab signing out deletes the database: let it.
  db.onversionchange = () => db.close()
  return db
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await open()
  try {
    return await run(db.transaction(STORE, mode).objectStore(STORE))
  } finally {
    db.close()
  }
}

async function wrappingKey(): Promise<CryptoKey> {
  const existing = await withStore('readonly', (store) =>
    request(store.get(WRAPPING_KEY) as IDBRequest<CryptoKey | undefined>),
  )
  if (existing) return existing
  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // not extractable
    ['encrypt', 'decrypt'],
  )
  await withStore('readwrite', (store) => request(store.put(key, WRAPPING_KEY)))
  return key
}

type Held = { iv: Uint8Array; ciphertext: ArrayBuffer }

/**
 * Keeps the encoded secrets for this auth user on this device.
 * `stillCurrent` is checked synchronously right before the write, inside
 * the transaction: if the user signed out during the encryption above, the
 * sign-out's erase already ran and nothing must be written after it.
 * Returns whether the keys were written.
 */
export async function holdKeys(
  authUserId: string,
  secrets: Uint8Array,
  stillCurrent: () => boolean,
): Promise<boolean> {
  const startedAt = erasures
  const key = await wrappingKey()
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
    if (!stillCurrent() || startedAt !== erasures) return false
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
    const key = await wrappingKey()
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
 * when the record could not be removed, so the page does not claim it was.
 */
export async function releaseHeldKeys(authUserId: string) {
  erasures++
  channel?.postMessage('erase')
  if (!(await databaseExists())) return
  await withStore('readwrite', (store) =>
    request(store.delete(`user:${authUserId}`)),
  )
}

/**
 * Removes everything, wrapping key included (sign-out). The records are
 * cleared first, in a normal transaction, so they are gone even when another
 * tab's connection keeps the database itself from being deleted at once.
 * Returns false when even that failed.
 */
export async function forgetDeviceKeys(): Promise<boolean> {
  erasures++
  channel?.postMessage('erase')
  let cleared = false
  try {
    await withStore('readwrite', (store) => request(store.clear()))
    cleared = true
  } catch {
    // No database yet, or storage is blocked: nothing could be kept either.
    cleared = !(await databaseExists())
  }
  await new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(DATABASE)
      // Blocked: the cleared, empty database stays until the other tab closes.
      req.onsuccess = req.onerror = req.onblocked = () => resolve()
    } catch {
      resolve()
    }
  })
  return cleared
}

async function databaseExists(): Promise<boolean> {
  try {
    const databases = await indexedDB.databases()
    return databases.some((info) => info.name === DATABASE)
  } catch {
    return true
  }
}
