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
  LoginSecrets,
  Store,
  UnlockedAccount,
  WireAccount,
  WireBundle,
  WirePasskeyUnlock,
} from '@shizuku86/e2ee'
import { apiOrigin, authClient } from './auth-client'
import { loadCrypto } from './crypto'
import {
  forgetDeviceKeys,
  holdKeys,
  isHoldingKeys,
  loadHeldKeys,
  releaseHeldKeys,
} from './device-keys'
import {
  confirmLoginPassword,
  deriveLogin,
  forgetLogin,
  forgetPasskey,
  loginFor,
  passkeyFor,
} from './login-secrets'
import { useSessionSettled } from './session-check'
import { OneAtATime } from './one-at-a-time'

// The account keys in this tab (docs/e2ee-design.md stage 2). They open
// with the login password (2.5): right after a password login without
// asking, otherwise (a passkey login on a new device) by asking for it
// once. They are then kept on this device until sign-out, unless the user
// chose not to.

export { loadCrypto }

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
  /**
   * The newest vault contents this tab holds, read at the moment of the
   * call (unlike `vault`, already the result of an `updateVault` that has
   * just returned); undefined while locked.
   */
  readVault: () => VaultContents | undefined
  refresh: () => Promise<void>
  /**
   * Creates the keys, guarded by the login password: the one this tab
   * signed in with, or `password`, checked with the server first.
   */
  prepareSetup: (password?: string) => Promise<PendingSecret>
  /** Opens the keys with the login password (or an older master password). */
  unlock: (password: string) => Promise<void>
  /** Opens them with the recovery key, then guards them with `password`. */
  recover: (recoveryKey: string, password: string) => Promise<void>
  lock: () => void
  /** Opened with an older master password: the login password does not yet. */
  needsLoginLink: boolean
  /**
   * Lets the login password (checked with the server) open the keys.
   * Throws `SameAsMaster` if it is the older master password, unless
   * `sameAsMaster` says the user means it.
   */
  confirmLink: (password: string, sameAsMaster?: boolean) => Promise<void>
  prepareNewRecoveryKey: () => Promise<PendingSecret>
  setHolding: (hold: boolean) => Promise<void>
  /**
   * The encrypted store (docs/e2ee-design.md stage 3) while unlocked: the
   * audiences and items this user owns or shares in.
   */
  store?: Store
}

const KeyringContext = createContext<Keyring | null>(null)

/** The password typed as the login password opens the older master row. */
export class SameAsMaster extends Error {
  constructor() {
    super(
      '以前のマスターパスワードと同じです。ログインのパスワードも同じ場合だけ、もう一度押してください。',
    )
  }
}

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
      '別の画面や端末で状態が変わりました。ページを開き直してください。',
      409,
    )
  if (!response.ok) throw new KeyringError('保存または読み込みに失敗しました。')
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
export const storeCheckpoints: E2eeModule.CheckpointStore = {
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

/**
 * Set when the user chose not to keep the keys on this device: they then
 * ask for the login password on every visit. Kept across sign-out, like
 * the checkpoint.
 */
const NO_HOLD_PREFIX = 'shizuku86-e2ee-nohold:'

function holdingDeclined(authUserId: string) {
  try {
    return window.localStorage.getItem(NO_HOLD_PREFIX + authUserId) !== null
  } catch {
    return false
  }
}

function declineHolding(authUserId: string, decline: boolean) {
  try {
    if (decline) window.localStorage.setItem(NO_HOLD_PREFIX + authUserId, '1')
    else window.localStorage.removeItem(NO_HOLD_PREFIX + authUserId)
  } catch {
    // Storage blocked: nothing is kept on this device anyway.
  }
}

export function KeyringProvider({ children }: { children: React.ReactNode }) {
  const session = authClient.useSession()
  const settled = useSessionSettled(session)
  const authUserId = session.data?.user.id
  const email = session.data?.user.email
  const [status, setStatus] = useState<KeyringStatus>('loading')
  const [error, setError] = useState<string>()
  const [account, setAccount] = useState<WireAccount>()
  const [fingerprint, setFingerprint] = useState<string>()
  const [holding, setHoldingState] = useState(false)
  const [vault, setVault] = useState<VaultContents>()
  // Opened with an older, separate master password: the login password
  // does not open the keys yet.
  const [needsLoginLink, setNeedsLoginLink] = useState(false)
  // The newest vault, for the store, which reads it right after a change.
  const latestVault = useRef<VaultContents | undefined>(undefined)
  const [store, setStore] = useState<Store>()
  const secrets = useRef<BundleSecrets | undefined>(undefined)
  // The passkey (signed in with in this tab) known to wrap the open keys.
  const passkeyWraps = useRef<string | undefined>(undefined)
  const vaultVersion = useRef(0n)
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

  /** Keeps the open keys on this device, unless the user declined (4.7). */
  const keepOnDevice = useCallback(
    async (op: { user: string; started: number }, open: BundleSecrets) => {
      if (holdingDeclined(op.user)) {
        // Another tab may have stopped keeping meanwhile: show the truth.
        if (op.started === generation.current) setHoldingState(false)
        return
      }
      try {
        const { e2ee } = await loadCrypto()
        const kept = await holdKeys(
          op.user,
          e2ee.encodeSecrets(open),
          () => op.started === generation.current,
        )
        if (op.started === generation.current) setHoldingState(kept)
      } catch {
        // Storage blocked: the login password is asked for next time.
      }
    },
    [],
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
      // Right after a passkey login in this tab: open with the keys this
      // passkey wraps (2.6), if it does yet.
      const proof = passkeyFor(authUserId)
      if (proof) {
        try {
          const row = (await api(
            `/me/passkey/${encodeURIComponent(proof.credentialId)}`,
          )) as WirePasskeyUnlock
          if (stale()) return
          const result = e2ee.unlockWithPasskey(
            sodium,
            authUserId,
            wire,
            row,
            proof.credentialId,
            proof.prf,
            checkpoint(),
          )
          passkeyWraps.current = proof.credentialId
          opened(result.secrets, result.vaultVersion, result.vault)
          void keepOnDevice({ user: authUserId, started }, result.secrets)
          return
        } catch (cause) {
          if (stale()) return
          if (/rolled back/.test(String(cause))) {
            setError(unlockMessage(cause))
            return setStatus('error')
          }
          // Not wrapped by this passkey yet, or for older keys: the
          // password once, and the passkey wraps them from then on.
        }
      }
      // Right after a password login in this tab: open without asking.
      const login = loginFor(authUserId)
      if (login) {
        try {
          const result = e2ee.unlockAccount(
            sodium,
            authUserId,
            wire,
            { password: login.unlock },
            checkpoint(),
          )
          if (stale()) return
          opened(result.secrets, result.vaultVersion, result.vault)
          void keepOnDevice({ user: authUserId, started }, result.secrets)
          return
        } catch {
          // An older master password guards the keys: ask for it once.
        }
      }
      setStatus('locked')
    } catch (cause) {
      if (stale()) return
      setError(
        cause instanceof KeyringError
          ? cause.message
          : '状態を確認できませんでした。',
      )
      setStatus('error')
    }
  }, [authUserId, opened, checkpoint, keepOnDevice])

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
      setNeedsLoginLink(false)
      if (!session.error) {
        forgetLogin()
        forgetPasskey()
        passkeyWraps.current = undefined
        void forgetDeviceKeys()
      }
      return
    }
    void refresh()
  }, [settled, authUserId, session.error, refresh])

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

  /** Wraps the keys with the login password's unlock value from now on. */
  const linkLogin = useCallback(
    async (op: Operation & { wire: WireAccount }, login: LoginSecrets) => {
      const held = secrets.current
      if (!held) throw new KeyringError('先にパスワードを入力してください。')
      const { e2ee, sodium } = await loadCrypto()
      await putBundle(
        op,
        op.wire,
        e2ee.rewrapWithPassword(sodium, held, login.unlock),
      )
      ensureCurrent(op)
      setNeedsLoginLink(false)
      await refresh()
    },
    [putBundle, ensureCurrent, refresh],
  )

  const unlock = useCallback(
    async (password: string) => {
      const op = begin()
      if (!email) throw new KeyringError('ログインが必要です。')
      const { e2ee, sodium } = await loadCrypto()
      const open = (value: string) =>
        e2ee.unlockAccount(
          sodium,
          op.user,
          op.wire,
          { password: value },
          checkpoint(),
        )
      const derived = await deriveLogin(email, password)
      let result
      let legacy = false
      try {
        result = open(derived.unlock)
      } catch (cause) {
        if (!/decryption failed/.test(String(cause)))
          throw new KeyringError(unlockMessage(cause))
        // Keys made before 2.5 are guarded by a separate master password.
        try {
          result = open(password)
          legacy = true
        } catch (second) {
          throw new KeyringError(unlockMessage(second))
        }
      }
      ensureCurrent(op)
      opened(result.secrets, result.vaultVersion, result.vault)
      void keepOnDevice(op, result.secrets)
      // From now on the login password opens them: the one this tab signed
      // in with. An older master password is never sent to the server to
      // check it, so without that login, ask for the login password.
      const login = loginFor(op.user) ?? (legacy ? undefined : derived)
      if (!login) return setNeedsLoginLink(true)
      if (login.unlock !== derived.unlock || legacy || result.needsRewrap)
        await linkLogin(op, login).catch(() => {
          // Retried on the next unlock.
          if (legacy) setNeedsLoginLink(true)
        })
    },
    [begin, email, checkpoint, ensureCurrent, opened, keepOnDevice, linkLogin],
  )

  const confirmLink = useCallback(
    async (password: string, sameAsMaster = false) => {
      const op = begin()
      if (!email) throw new KeyringError('ログインが必要です。')
      if (!sameAsMaster) {
        // Checking it sends it to the server: refuse the master password.
        const { e2ee, sodium } = await loadCrypto()
        let isMaster = false
        try {
          e2ee.unlockAccount(
            sodium,
            op.user,
            op.wire,
            { password },
            checkpoint(),
          )
          isMaster = true
        } catch {
          // Not the master password: go on.
        }
        if (isMaster) throw new SameAsMaster()
      }
      const login = await confirmLoginPassword({ id: op.user, email }, password)
      ensureCurrent(op)
      await linkLogin(op, login)
    },
    [begin, email, checkpoint, ensureCurrent, linkLogin],
  )

  const recover = useCallback(
    async (recoveryKey: string, password: string) => {
      const op = begin()
      if (!email) throw new KeyringError('ログインが必要です。')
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
        throw new KeyringError(unlockMessage(cause, 'キー'))
      }
      // The password typed here, checked with the server (it may have been
      // reset since this tab signed in).
      const login = await confirmLoginPassword({ id: op.user, email }, password)
      ensureCurrent(op)
      opened(result.secrets, result.vaultVersion, result.vault)
      void keepOnDevice(op, result.secrets)
      await linkLogin(op, login)
    },
    [begin, email, checkpoint, ensureCurrent, opened, keepOnDevice, linkLogin],
  )

  const prepareSetup = useCallback(
    async (password?: string): Promise<PendingSecret> => {
      if (!authUserId || !email) throw new KeyringError('ログインが必要です。')
      const op = { user: authUserId, started: generation.current }
      const login =
        loginFor(op.user) ??
        (await confirmLoginPassword({ id: op.user, email }, password ?? ''))
      ensureCurrent(op)
      const { e2ee, sodium } = await loadCrypto()
      const created = e2ee.createAccount(
        sodium,
        op.user,
        login.unlock,
        new Date(),
      )
      return {
        recoveryKey: created.recoveryKey,
        commit: async () => {
          await write(op, '/me', 'POST', created.wire)
          setAccount(created.wire)
          opened(created.secrets, 1n, { ...e2ee.EMPTY_VAULT })
          void keepOnDevice(op, created.secrets)
          await refresh()
        },
      }
    },
    [authUserId, email, ensureCurrent, write, opened, keepOnDevice, refresh],
  )

  const prepareNewRecoveryKey =
    useCallback(async (): Promise<PendingSecret> => {
      const op = begin()
      if (!secrets.current)
        throw new KeyringError('先にパスワードを入力してください。')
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

  // The vault's changes in this tab go one at a time: started together (the
  // first opening of the library, items, food and sleep), they would only
  // conflict with each other on the server.
  const vaultChanges = useRef(new OneAtATime())
  const writeVault = useCallback(
    async (change: (vault: VaultContents) => VaultContents | undefined) => {
      const op = begin()
      const { e2ee, sodium } = await loadCrypto()
      for (let attempt = 1; ; attempt++) {
        const held = secrets.current
        if (!held) throw new KeyringError('先にパスワードを入力してください。')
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
  const updateVault = useCallback(
    (change: (vault: VaultContents) => VaultContents | undefined) =>
      vaultChanges.current.run(() => writeVault(change)),
    [writeVault],
  )

  const setHolding = useCallback(
    async (hold: boolean) => {
      if (!authUserId) return
      const op = { user: authUserId, started: generation.current }
      declineHolding(op.user, !hold)
      if (!hold) {
        try {
          await releaseHeldKeys(op.user)
        } catch {
          throw new KeyringError(
            'この端末のデータを消せませんでした。ブラウザのサイトデータを削除してください。',
          )
        }
        setHoldingState(false)
        return
      }
      if (!secrets.current)
        throw new KeyringError('先にパスワードを入力してください。')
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
          '別の画面で設定が変わったため、記憶しませんでした。もう一度お試しください。',
        )
      setHoldingState(true)
    },
    [authUserId, ensureCurrent],
  )

  // Signed in with a passkey that does not wrap the keys yet: once they
  // are open (by the password, or kept on this device), let it wrap them,
  // so the next passkey login opens them anywhere (2.6).
  useEffect(() => {
    if (status !== 'unlocked' || !authUserId || !account) return
    const proof = passkeyFor(authUserId)
    const held = secrets.current
    if (!proof || !held || passkeyWraps.current === proof.credentialId) return
    passkeyWraps.current = proof.credentialId
    const op = { user: authUserId, started: generation.current }
    void loadCrypto()
      .then(({ e2ee, sodium }) =>
        write(
          op,
          `/me/passkey/${encodeURIComponent(proof.credentialId)}`,
          'PUT',
          e2ee.sealForPasskey(sodium, held, proof.credentialId, proof.prf),
        ),
      )
      .catch(() => {
        // Tried again on the next passkey login.
        if (passkeyWraps.current === proof.credentialId)
          passkeyWraps.current = undefined
      })
  }, [status, authUserId, account, write])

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
              throw new KeyringError('先にパスワードを入力してください。')
            return latestVault.current
          },
          updateVault,
          checkpoints: storeCheckpoints,
          transport: {
            request: async (path, init = {}) => {
              if (secrets.current !== held)
                throw new KeyringError('先にパスワードを入力してください。')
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

  const readVault = useCallback(
    () => (secrets.current ? latestVault.current : undefined),
    [],
  )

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
      readVault,
      refresh,
      prepareSetup,
      unlock,
      recover,
      lock,
      needsLoginLink,
      confirmLink,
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
      readVault,
      refresh,
      prepareSetup,
      unlock,
      recover,
      lock,
      needsLoginLink,
      confirmLink,
      prepareNewRecoveryKey,
      setHolding,
      store,
    ],
  )
  return (
    <KeyringContext.Provider value={value}>{children}</KeyringContext.Provider>
  )
}

function unlockMessage(cause: unknown, what = 'パスワード') {
  const message = cause instanceof Error ? cause.message : ''
  if (/decryption failed/.test(message)) return `${what}が違います。`
  if (/rolled back/.test(message))
    return 'サーバーが以前より古い鍵の状態を返しました。安全のため開けません。'
  if (/certificate|public keys/.test(message))
    return '鍵の証明が正しくありません。安全のため開けません。'
  if (/out of range|recovery key/.test(message))
    return `${what}の形式が正しくありません。`
  return '開けませんでした。'
}

export function useKeyring() {
  const keyring = useContext(KeyringContext)
  if (!keyring) throw new Error('KeyringProvider is required')
  return keyring
}

export { KeyringError }
