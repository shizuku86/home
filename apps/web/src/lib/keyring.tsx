import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type * as E2eeModule from '@shizuku86/e2ee'
import type {
  BundleSecrets,
  Checkpoint,
  Sodium,
  Store,
  UnlockedAccount,
  WireAccount,
  WireBundle,
} from '@shizuku86/e2ee'
import { apiOrigin, authClient } from './auth-client'
import {
  forgetDeviceKeys,
  holdKeys,
  isHoldingKeys,
  loadHeldKeys,
  releaseHeldKeys,
} from './device-keys'
import { useSessionSettled } from './session-check'

// The account keys in this tab (docs/e2ee-design.md stage 2). libsodium is
// loaded only when a page asks for the keys, so other pages stay light.
// Secrets live in memory while unlocked and are dropped on lock, after a
// quiet period, and on sign-out.

export const AUTO_LOCK_MINUTES = 15

type E2ee = typeof E2eeModule
let loading: Promise<{ e2ee: E2ee; sodium: Sodium }> | undefined
export function loadCrypto() {
  loading ??= import('@shizuku86/e2ee').then(async (e2ee) => ({
    e2ee,
    sodium: await e2ee.loadSodium(),
  }))
  return loading
}

export type KeyringStatus =
  'signed-out' | 'loading' | 'not-set-up' | 'locked' | 'unlocked' | 'error'

/** The vault contents (A.4): JSON only the owner can read. */
export type VaultContents = UnlockedAccount['vault']

export interface PendingSecret {
  /** Shown once (4.8). */
  recoveryKey: string
  /** Saves it after the user confirmed keeping the recovery key. */
  commit: () => Promise<void>
}

interface Keyring {
  status: KeyringStatus
  error?: string
  /** The signing key fingerprint, in groups for reading out. */
  fingerprint?: string
  keyVersion?: string
  holding: boolean
  /** The signed-in user the keys belong to. */
  authUserId?: string
  /** The public keys and stored ciphertext as the server returned them. */
  account?: WireAccount
  /** The vault contents while unlocked. */
  vault?: VaultContents
  /**
   * Changes the vault: reads the newest version from the server, applies
   * `change` to a copy (return undefined to leave it), and stores it as the
   * next version. Retried when another tab or device wrote meanwhile, so
   * `change` must only depend on its argument and what it closes over.
   */
  updateVault: (
    change: (vault: VaultContents) => VaultContents | undefined,
  ) => Promise<VaultContents>
  refresh: () => Promise<void>
  prepareSetup: (masterPassword: string) => Promise<PendingSecret>
  unlock: (masterPassword: string) => Promise<void>
  recover: (recoveryKey: string, newPassword: string) => Promise<void>
  lock: () => void
  changePassword: (newPassword: string) => Promise<void>
  prepareNewRecoveryKey: () => Promise<PendingSecret>
  setHolding: (hold: boolean) => Promise<void>
  /**
   * The encrypted store (docs/e2ee-design.md stage 3) while unlocked: the
   * audiences and items this user owns or shares in.
   */
  store?: Store
}

const KeyringContext = createContext<Keyring | null>(null)

class KeyringError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

async function api(path: string, init?: RequestInit) {
  const response = await fetch(`${apiOrigin}/api/v1/keys${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (response.status === 409)
    throw new KeyringError(
      '別の画面や端末で、鍵またはログイン中の利用者が変わりました。ページを開き直してください。',
      409,
    )
  if (!response.ok)
    throw new KeyringError('鍵の保存または読み込みに失敗しました。')
  return response.json() as Promise<unknown>
}

/**
 * The rollback checkpoint (8.5) is kept outside the `shizuku86:` storage
 * that sign-out clears: forgetting it would let a server serve an older
 * key or vault state to this device after the next sign-in. It holds only
 * version numbers.
 */
const CHECKPOINT_PREFIX = 'shizuku86-e2ee-checkpoint:'

function readCheckpoint(authUserId: string) {
  try {
    const text = window.localStorage.getItem(CHECKPOINT_PREFIX + authUserId)
    return text
      ? (JSON.parse(text) as { keyVersion: string; vaultVersion: string })
      : undefined
  } catch {
    return undefined
  }
}

/** The store's checkpoints (8.5), kept like the keyring's own. */
const storeCheckpoints: E2eeModule.CheckpointStore = {
  get: (key) => {
    try {
      return BigInt(
        window.localStorage.getItem(STORE_CHECKPOINT_PREFIX + key) ?? '0',
      )
    } catch {
      return 0n
    }
  },
  raise: (key, value) => {
    try {
      if (value > storeCheckpoints.get(key))
        window.localStorage.setItem(
          STORE_CHECKPOINT_PREFIX + key,
          value.toString(),
        )
    } catch {
      // Storage blocked: this device simply cannot detect rollbacks.
    }
  },
}
const STORE_CHECKPOINT_PREFIX = 'shizuku86-e2ee-store:'

function writeCheckpoint(
  authUserId: string,
  value: { keyVersion: string; vaultVersion: string },
) {
  try {
    window.localStorage.setItem(
      CHECKPOINT_PREFIX + authUserId,
      JSON.stringify(value),
    )
  } catch {
    // Storage blocked: this device simply cannot detect rollbacks.
  }
}

export function KeyringProvider({ children }: { children: React.ReactNode }) {
  const session = authClient.useSession()
  const settled = useSessionSettled(session)
  const authUserId = session.data?.user.id
  const [status, setStatus] = useState<KeyringStatus>('loading')
  const [error, setError] = useState<string>()
  const [account, setAccount] = useState<WireAccount>()
  const [fingerprint, setFingerprint] = useState<string>()
  const [holding, setHoldingState] = useState(false)
  const [vault, setVault] = useState<VaultContents>()
  // The newest vault, for the store, which reads it right after a change.
  const latestVault = useRef<VaultContents | undefined>(undefined)
  const [store, setStore] = useState<Store>()
  const secrets = useRef<BundleSecrets | undefined>(undefined)
  const vaultVersion = useRef(0n)
  const lockTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Raised whenever the signed-in user changes. Work started for an earlier
  // user (a slow read, an unlock) checks it after each await and drops its
  // result, so it can never bring back keys or state after a sign-out.
  const generation = useRef(0)

  const checkpoint = useCallback((): Checkpoint => {
    const saved = authUserId ? readCheckpoint(authUserId) : undefined
    return {
      keyVersion: BigInt(saved?.keyVersion ?? '1'),
      vaultVersion: BigInt(saved?.vaultVersion ?? '1'),
    }
  }, [authUserId])

  const remember = useCallback(
    (keyVersion: bigint, version: bigint) => {
      if (!authUserId) return
      const previous = checkpoint()
      writeCheckpoint(authUserId, {
        keyVersion: String(
          keyVersion > previous.keyVersion ? keyVersion : previous.keyVersion,
        ),
        vaultVersion: String(
          version > previous.vaultVersion ? version : previous.vaultVersion,
        ),
      })
    },
    [authUserId, checkpoint],
  )

  const lock = useCallback(() => {
    secrets.current = undefined
    latestVault.current = undefined
    setVault(undefined)
    clearTimeout(lockTimer.current)
    setStatus((current) => (current === 'unlocked' ? 'locked' : current))
  }, [])

  const opened = useCallback(
    (next: BundleSecrets, version: bigint, contents: VaultContents) => {
      secrets.current = next
      vaultVersion.current = version
      latestVault.current = contents
      setVault(contents)
      remember(next.keyVersion, version)
      setError(undefined)
      setStatus('unlocked')
    },
    [remember],
  )

  const refresh = useCallback(async () => {
    if (!authUserId) return
    const started = generation.current
    const stale = () => started !== generation.current
    setStatus('loading')
    try {
      const [{ e2ee, sodium }, body] = await Promise.all([
        loadCrypto(),
        api('/me') as Promise<{ account: WireAccount | null }>,
      ])
      const isHolding = await isHoldingKeys(authUserId)
      if (stale()) return
      const wire = body.account
      setAccount(wire ?? undefined)
      setHoldingState(isHolding)
      if (!wire) {
        secrets.current = undefined
        setVault(undefined)
        setStatus('not-set-up')
        return
      }
      const fp = e2ee.ownFingerprint(sodium, wire)
      setFingerprint(
        Array.from(fp, (b) => b.toString(16).padStart(2, '0'))
          .join('')
          .match(/.{4}/g)!
          .join(' '),
      )
      if (secrets.current) return setStatus('unlocked')
      const held = await loadHeldKeys(authUserId)
      if (stale()) return
      if (held) {
        try {
          // Opens and authenticates the vault and checks the checkpoint,
          // exactly as unlocking with the password does.
          const kept = e2ee.unlockWithHeldSecrets(
            sodium,
            authUserId,
            wire,
            held,
            checkpoint(),
          )
          return opened(kept.secrets, kept.vaultVersion, kept.vault)
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : ''
          if (/rolled back|decryption failed/.test(message)) {
            // The server's state is older or not authentic: say so rather
            // than quietly asking for the password.
            setError(
              /rolled back/.test(message)
                ? unlockMessage(cause)
                : 'サーバーにある鍵の保管庫が壊れているか、書き換えられています。安全のため開けません。',
            )
            return setStatus('error')
          }
          // The account's keys changed since: forget the stale copy.
          await releaseHeldKeys(authUserId).catch(() => undefined)
          if (stale()) return
          setHoldingState(false)
        }
      }
      setStatus('locked')
    } catch (cause) {
      if (stale()) return
      setError(
        cause instanceof KeyringError
          ? cause.message
          : '鍵の状態を確認できませんでした。',
      )
      setStatus('error')
    }
  }, [authUserId, opened, checkpoint])

  // Follow the sign-in: load on sign-in, drop everything on sign-out.
  useEffect(() => {
    if (!settled) return
    generation.current++
    secrets.current = undefined
    setVault(undefined)
    if (!authUserId) {
      secrets.current = undefined
      setAccount(undefined)
      setStatus('signed-out')
      if (!session.error) void forgetDeviceKeys()
      return
    }
    void refresh()
  }, [settled, authUserId, session.error, refresh])

  // Lock after a quiet period (4.7).
  useEffect(() => {
    if (status !== 'unlocked') return
    const restart = () => {
      clearTimeout(lockTimer.current)
      lockTimer.current = setTimeout(lock, AUTO_LOCK_MINUTES * 60_000)
    }
    restart()
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    for (const name of events) window.addEventListener(name, restart)
    return () => {
      clearTimeout(lockTimer.current)
      for (const name of events) window.removeEventListener(name, restart)
    }
  }, [status, lock])

  /**
   * Fixes who an operation is for when it starts. Every write checks it
   * again just before sending and names the user to the API, which refuses
   * it if the session has switched meanwhile (another tab signing in).
   */
  const begin = useCallback(() => {
    if (!authUserId || !account) throw new KeyringError('鍵が見つかりません。')
    return { user: authUserId, started: generation.current, wire: account }
  }, [authUserId, account])

  type Operation = { user: string; started: number }

  const ensureCurrent = useCallback((op: Operation) => {
    if (op.started !== generation.current)
      throw new KeyringError(
        'ログインしている利用者が変わりました。ページを開き直してください。',
      )
  }, [])

  const write = useCallback(
    async (op: Operation, path: string, method: string, body: unknown) => {
      ensureCurrent(op)
      await api(path, {
        method,
        headers: { 'X-Expected-User': op.user },
        body: JSON.stringify(body),
      })
      ensureCurrent(op)
    },
    [ensureCurrent],
  )

  /** Replaces a bundle, naming the revision this tab read (409 if changed). */
  const putBundle = useCallback(
    async (op: Operation, wire: WireAccount, bundle: WireBundle) => {
      const read = wire.bundles.find((stored) => stored.kind === bundle.kind)
      await write(op, '/me/bundle', 'PUT', {
        keyVersion: wire.keyVersion,
        expectedRevision: read?.revision ?? '1',
        bundle,
      })
    },
    [write],
  )

  const unlock = useCallback(
    async (masterPassword: string) => {
      const op = begin()
      const { e2ee, sodium } = await loadCrypto()
      let result
      try {
        result = e2ee.unlockAccount(
          sodium,
          op.user,
          op.wire,
          { password: masterPassword },
          checkpoint(),
        )
      } catch (cause) {
        throw new KeyringError(unlockMessage(cause))
      }
      ensureCurrent(op)
      opened(result.secrets, result.vaultVersion, result.vault)
      if (holding) {
        const kept = await holdKeys(
          op.user,
          e2ee.encodeSecrets(result.secrets),
          () => op.started === generation.current,
        )
        // Another tab stopped keeping (or erased) meanwhile: show the truth.
        if (!kept && op.started === generation.current) setHoldingState(false)
      }
      if (result.needsRewrap) {
        // Older, weaker Argon2id settings: rewrap with today's (A.3). If
        // another tab changed the bundle meanwhile, its change wins.
        try {
          await putBundle(
            op,
            op.wire,
            e2ee.rewrapWithPassword(sodium, result.secrets, masterPassword),
          )
        } catch {
          // Retried on the next unlock.
        }
      }
    },
    [begin, checkpoint, ensureCurrent, opened, holding, putBundle],
  )

  const recover = useCallback(
    async (recoveryKey: string, newPassword: string) => {
      const op = begin()
      const { e2ee, sodium } = await loadCrypto()
      let result
      try {
        result = e2ee.unlockAccount(
          sodium,
          op.user,
          op.wire,
          { recoveryKey },
          checkpoint(),
        )
      } catch (cause) {
        throw new KeyringError(unlockMessage(cause, 'リカバリーキー'))
      }
      await putBundle(
        op,
        op.wire,
        e2ee.rewrapWithPassword(sodium, result.secrets, newPassword),
      )
      opened(result.secrets, result.vaultVersion, result.vault)
      await refresh()
    },
    [begin, checkpoint, putBundle, opened, refresh],
  )

  const prepareSetup = useCallback(
    async (masterPassword: string): Promise<PendingSecret> => {
      if (!authUserId) throw new KeyringError('ログインが必要です。')
      const op = { user: authUserId, started: generation.current }
      const { e2ee, sodium } = await loadCrypto()
      const created = e2ee.createAccount(
        sodium,
        op.user,
        masterPassword,
        new Date(),
      )
      return {
        recoveryKey: created.recoveryKey,
        commit: async () => {
          await write(op, '/me', 'POST', created.wire)
          setAccount(created.wire)
          opened(created.secrets, 1n, { ...e2ee.EMPTY_VAULT })
          await refresh()
        },
      }
    },
    [authUserId, write, opened, refresh],
  )

  const changePassword = useCallback(
    async (newPassword: string) => {
      const op = begin()
      if (!secrets.current) throw new KeyringError('先に鍵を開いてください。')
      const { e2ee, sodium } = await loadCrypto()
      await putBundle(
        op,
        op.wire,
        e2ee.rewrapWithPassword(sodium, secrets.current, newPassword),
      )
      await refresh()
    },
    [begin, putBundle, refresh],
  )

  const prepareNewRecoveryKey =
    useCallback(async (): Promise<PendingSecret> => {
      const op = begin()
      if (!secrets.current) throw new KeyringError('先に鍵を開いてください。')
      const { e2ee, sodium } = await loadCrypto()
      const { recoveryKey, bundle } = e2ee.reissueRecoveryKey(
        sodium,
        secrets.current,
      )
      return {
        recoveryKey,
        commit: async () => {
          await putBundle(op, op.wire, bundle)
          await refresh()
        },
      }
    }, [begin, putBundle, refresh])

  const updateVault = useCallback(
    async (change: (vault: VaultContents) => VaultContents | undefined) => {
      const op = begin()
      const { e2ee, sodium } = await loadCrypto()
      for (let attempt = 1; ; attempt++) {
        const held = secrets.current
        if (!held) throw new KeyringError('先に鍵を開いてください。')
        const body = (await api('/me')) as { account: WireAccount | null }
        ensureCurrent(op)
        if (!body.account) throw new KeyringError('鍵が見つかりません。')
        let current
        try {
          current = e2ee.readVault(
            sodium,
            op.user,
            body.account,
            held,
            checkpoint(),
          )
        } catch (cause) {
          throw new KeyringError(unlockMessage(cause))
        }
        remember(held.keyVersion, current.vaultVersion)
        const next = change(structuredClone(current.vault))
        if (!next) {
          if (secrets.current === held) latestVault.current = current.vault
          setVault(current.vault)
          return current.vault
        }
        const sealed = e2ee.sealNextVault(
          sodium,
          held,
          current.vaultVersion,
          next,
        )
        try {
          await write(op, '/me/vault', 'PUT', {
            keyVersion: body.account.keyVersion,
            expectedVersion: current.vaultVersion.toString(),
            vault: sealed,
          })
        } catch (cause) {
          // Another tab or device wrote first: apply the change to theirs.
          if (
            cause instanceof KeyringError &&
            cause.status === 409 &&
            attempt < 3
          )
            continue
          throw cause
        }
        const version = BigInt(sealed.version)
        if (secrets.current === held) {
          vaultVersion.current = version
          latestVault.current = next
          setVault(next)
        }
        remember(held.keyVersion, version)
        return next
      }
    },
    [begin, ensureCurrent, checkpoint, remember, write],
  )

  const setHolding = useCallback(
    async (hold: boolean) => {
      if (!authUserId) return
      const op = { user: authUserId, started: generation.current }
      if (!hold) {
        try {
          await releaseHeldKeys(op.user)
        } catch {
          throw new KeyringError(
            'この端末に保持した鍵を消せませんでした。ブラウザのサイトデータを削除してください。',
          )
        }
        setHoldingState(false)
        return
      }
      if (!secrets.current) throw new KeyringError('先に鍵を開いてください。')
      const { e2ee } = await loadCrypto()
      ensureCurrent(op)
      const kept = await holdKeys(
        op.user,
        e2ee.encodeSecrets(secrets.current),
        () => op.started === generation.current,
      )
      ensureCurrent(op)
      if (!kept)
        throw new KeyringError(
          '別の画面で鍵の保持がやめられたため、保持しませんでした。もう一度お試しください。',
        )
      setHoldingState(true)
    },
    [authUserId, ensureCurrent],
  )

  // One store per unlock; dropped with the keys.
  const unlocked = status === 'unlocked'
  useEffect(() => {
    const held = secrets.current
    if (!unlocked || !held || !authUserId || !account) {
      setStore(undefined)
      return
    }
    let current = true
    const user = authUserId
    void loadCrypto().then(({ e2ee, sodium }) => {
      if (!current || secrets.current !== held) return
      setStore(
        e2ee.createStore({
          sodium,
          authUserId: user,
          secrets: held,
          signingPublicKey: account.signingPublicKey,
          readVault: () => {
            if (secrets.current !== held || !latestVault.current)
              throw new KeyringError('先に鍵を開いてください。')
            return latestVault.current
          },
          updateVault,
          checkpoints: storeCheckpoints,
          transport: {
            request: async (path, init = {}) => {
              if (secrets.current !== held)
                throw new KeyringError('先に鍵を開いてください。')
              const method = init.method ?? 'GET'
              const response = await fetch(`${apiOrigin}/api/v1${path}`, {
                method,
                credentials: 'include',
                headers: {
                  'Content-Type': 'application/json',
                  ...(method === 'GET' ? {} : { 'X-Expected-User': user }),
                },
                ...(init.body === undefined
                  ? {}
                  : { body: JSON.stringify(init.body) }),
              })
              return {
                status: response.status,
                json: await response.json().catch(() => null),
              }
            },
          },
        }),
      )
    })
    return () => {
      current = false
    }
  }, [unlocked, authUserId, account, updateVault])

  const value = useMemo<Keyring>(
    () => ({
      status,
      error,
      fingerprint,
      keyVersion: account?.keyVersion,
      holding,
      authUserId,
      account,
      vault,
      updateVault,
      refresh,
      prepareSetup,
      unlock,
      recover,
      lock,
      changePassword,
      prepareNewRecoveryKey,
      setHolding,
      store,
    }),
    [
      status,
      error,
      fingerprint,
      account,
      holding,
      authUserId,
      vault,
      updateVault,
      refresh,
      prepareSetup,
      unlock,
      recover,
      lock,
      changePassword,
      prepareNewRecoveryKey,
      setHolding,
      store,
    ],
  )
  return (
    <KeyringContext.Provider value={value}>{children}</KeyringContext.Provider>
  )
}

function unlockMessage(cause: unknown, what = 'マスターパスワード') {
  const message = cause instanceof Error ? cause.message : ''
  if (/decryption failed/.test(message)) return `${what}が違います。`
  if (/rolled back/.test(message))
    return 'サーバーが以前より古い鍵の状態を返しました。安全のため開けません。'
  if (/certificate|public keys/.test(message))
    return '鍵の証明が正しくありません。安全のため開けません。'
  if (/out of range|recovery key/.test(message))
    return `${what}の形式が正しくありません。`
  return '鍵を開けませんでした。'
}

export function useKeyring() {
  const keyring = useContext(KeyringContext)
  if (!keyring) throw new Error('KeyringProvider is required')
  return keyring
}

export { KeyringError }
