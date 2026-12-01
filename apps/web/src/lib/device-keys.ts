// Keeping the unlocked account keys on this device (docs/e2ee-design.md
// 4.7). Only when the user chooses it: the secrets are encrypted with an
// AES-GCM key that WebCrypto creates as non-extractable and stores in
// IndexedDB, so the raw key never leaves the browser's key store. Code
// running in the page can still use it, so this does not protect against
// XSS or malicious code (A5); the settings page says so.

const DATABASE = 'shizuku86-e2ee'
const STORE = 'device'
const WRAPPING_KEY = 'wrapping-key'

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function open(): Promise<IDBDatabase> {
  const req = indexedDB.open(DATABASE, 1)
  req.onupgradeneeded = () => req.result.createObjectStore(STORE)
  return request(req)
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

/** Keeps the encoded secrets for this auth user on this device. */
export async function holdKeys(authUserId: string, secrets: Uint8Array) {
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
  await withStore('readwrite', (store) =>
    request(store.put({ iv, ciphertext } satisfies Held, `user:${authUserId}`)),
  )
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

/** Stops keeping one user's keys; the wrapping key stays for others. */
export async function releaseHeldKeys(authUserId: string) {
  try {
    await withStore('readwrite', (store) =>
      request(store.delete(`user:${authUserId}`)),
    )
  } catch {
    // Nothing kept.
  }
}

/** Removes everything, wrapping key included (sign-out). */
export function forgetDeviceKeys(): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(DATABASE)
      req.onsuccess = req.onerror = req.onblocked = () => resolve()
    } catch {
      resolve()
    }
  })
}
