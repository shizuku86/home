import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  BundleSecrets,
  Checkpoint,
  LoginSecrets,
  Store,
  WireAccount,
  WireBundle,
} from '@shizuku86/e2ee'
import { authClient } from './auth-client'
import { loadCrypto } from './crypto'
import {
  forgetDeviceKeys,
  holdKeys,
  isHoldingKeys,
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
import {
  readCheckpoint,
  storeCheckpoints,
  writeCheckpoint,
} from './keys/checkpoints'
import { declineHolding, holdingDeclined } from './keys/holding-choice'
import { KeyringContext } from './keys/keyring-context'
import { KeyringError } from './keys/keyring-error'
import type {
  Keyring,
  KeyringStatus,
  PendingSecret,
  VaultContents,
} from './keys/keyring-types'
import { api } from './keys/keys-api'
import { fingerprintText } from './keys/fingerprint-text'
import { openWithoutAsking } from './keys/open-without-asking'
import { storeTransport } from './keys/store-transport'
import { writeVault } from './keys/write-vault'
import { unlockMessage } from './keys/unlock-message'

// The account keys in this tab (docs/e2ee-design.md stage 2). They open
// with the login password (2.5): right after a password login without
// asking, otherwise (a passkey login on a new device) by asking for it
// once. They are then kept on this device until sign-out, unless the user
// chose not to.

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
      setFingerprint(fingerprintText(e2ee.ownFingerprint(sodium, wire)))
      if (secrets.current) return setStatus('unlocked')
      const opening = await openWithoutAsking({
        crypto: { e2ee, sodium },
        user: authUserId,
        wire,
        checkpoint,
        stale,
      })
      // Checked again here: the user may have changed after the last check
      // inside, and nothing of an earlier user's is applied.
      if (stale() || opening.kind === 'stale') return
      if (opening.releasedHeld) setHoldingState(false)
      if (opening.kind === 'refused') {
        setError(opening.message)
        return setStatus('error')
      }
      if (opening.kind === 'opened') {
        if (opening.passkey) passkeyWraps.current = opening.passkey
        opened(opening.secrets, opening.vaultVersion, opening.vault)
        if (!opening.held)
          void keepOnDevice({ user: authUserId, started }, opening.secrets)
        return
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
    if (!authUserId || !account)
      throw new KeyringError(
        'アカウントの情報が見つかりません。ページを開き直してください。',
      )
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
      try {
        result = open(derived.unlock)
      } catch (cause) {
        throw new KeyringError(unlockMessage(cause))
      }
      ensureCurrent(op)
      opened(result.secrets, result.vaultVersion, result.vault)
      void keepOnDevice(op, result.secrets)
      // From now on the password this tab signed in with opens them (it
      // may have been changed since the keys were last wrapped).
      const login = loginFor(op.user) ?? derived
      if (login.unlock !== derived.unlock || result.needsRewrap)
        await linkLogin(op, login).catch(() => {
          // Retried on the next unlock.
        })
    },
    [begin, email, checkpoint, ensureCurrent, opened, keepOnDevice, linkLogin],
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
  const writeVaultNow = useCallback(
    async (
      op: Operation,
      change: (vault: VaultContents) => VaultContents | undefined,
    ) => {
      // Waited behind other changes: still for the user it was asked for.
      ensureCurrent(op)
      const written = await writeVault({
        secrets: () => secrets.current,
        user: op.user,
        checkpoint,
        ensureCurrent: () => ensureCurrent(op),
        write: (path, method, body) => write(op, path, method, body),
        remember,
        change,
      })
      // Nothing of an earlier user's is shown after a sign-out meanwhile.
      ensureCurrent(op)
      if (!written.changed) {
        if (secrets.current === written.held)
          latestVault.current = written.vault
        setVault(written.vault)
        return written.vault
      }
      if (secrets.current === written.held) {
        vaultVersion.current = written.version
        latestVault.current = written.vault
        setVault(written.vault)
      }
      return written.vault
    },
    [ensureCurrent, checkpoint, remember, write],
  )
  const updateVault = useCallback(
    async (change: (vault: VaultContents) => VaultContents | undefined) => {
      // The user is fixed when the change is asked for, not when its turn
      // comes: a sign-out meanwhile drops it instead of giving it to the
      // next user's vault.
      const op = begin()
      return vaultChanges.current.run(() => writeVaultNow(op, change))
    },
    [begin, writeVaultNow],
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
          transport: storeTransport(user, () => secrets.current === held),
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
      prepareNewRecoveryKey,
      setHolding,
      store,
    ],
  )
  return (
    <KeyringContext.Provider value={value}>{children}</KeyringContext.Provider>
  )
}
