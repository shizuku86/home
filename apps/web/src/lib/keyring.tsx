import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  BundleSecrets,
  LoginSecrets,
  WireAccount,
  WireBundle,
} from '@shizuku86/e2ee'
import { authClient } from './auth-client'
import { loadCrypto } from './crypto'
import { forgetDeviceKeys, isHoldingKeys } from './device-keys'
import { forgetPasskey } from './login/passkey-login'
import {
  confirmLoginPassword,
  forgetLogin,
  loginFor,
} from './login/password-login'
import { useSessionSettled } from './session-check'
import { OneAtATime } from './one-at-a-time'
import { accountCheckpoint, raiseAccountCheckpoint } from './keys/checkpoints'
import { changeHolding, keepOnDevice } from './keys/keep-on-device'
import { KeyringContext } from './keys/keyring-context'
import { KeyringError } from './keys/keyring-error'
import { requireEmail, requireOpen } from './keys/keyring-guards'
import type {
  Keyring,
  KeyringStatus,
  PendingSecret,
  VaultContents,
} from './keys/keyring-types'
import { putBundle, writeAs } from './keys/keyring-writes'
import { api } from './keys/keys-api'
import { fingerprintText } from './keys/fingerprint-text'
import {
  openWithPassword,
  openWithRecoveryKey,
} from './keys/open-with-typed-secret'
import { openWithoutAsking } from './keys/open-without-asking'
import { useKeyringStore } from './keys/use-keyring-store'
import { usePasskeyWrap } from './keys/use-passkey-wrap'
import { UserGeneration } from './keys/user-generation'
import type { Operation } from './keys/user-generation'
import { writeVault } from './keys/write-vault'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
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
  const secrets = useRef<BundleSecrets | undefined>(undefined)
  // The passkey (signed in with in this tab) known to wrap the open keys.
  const passkeyWraps = useRef<string | undefined>(undefined)
  const vaultVersion = useRef(0n)
  const [generation] = useState(() => new UserGeneration())

  const checkpoint = useCallback(
    () => accountCheckpoint(authUserId),
    [authUserId],
  )

  const remember = useCallback(
    (keyVersion: bigint, version: bigint) => {
      if (authUserId) raiseAccountCheckpoint(authUserId, keyVersion, version)
    },
    [authUserId],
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
  const keep = useCallback(
    (op: Operation, open: BundleSecrets) =>
      void keepOnDevice(generation, op, open, setHoldingState),
    [generation],
  )

  const refresh = useCallback(async () => {
    if (!authUserId) return
    const op = generation.begin(authUserId)
    const stale = () => !generation.isCurrent(op)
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
        if (!opening.held) keep(op, opening.secrets)
        return
      }
      setStatus('locked')
    } catch (cause) {
      if (stale()) return
      setError(
        cause instanceof KeyringError
          ? cause.message
          : say('keyring.set-error'),
      )
      setStatus('error')
    }
  }, [authUserId, generation, opened, checkpoint, keep])

  // Follow the sign-in: load on sign-in, drop everything on sign-out.
  useEffect(() => {
    if (!settled) return
    generation.advance()
    secrets.current = undefined
    setVault(undefined)
    if (!authUserId) {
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
  }, [settled, authUserId, session.error, generation, refresh])

  /**
   * Fixes who an operation is for when it starts. Every write checks it
   * again just before sending and names the user to the API, which refuses
   * it if the session has switched meanwhile (another tab signing in).
   */
  const begin = useCallback(() => {
    if (!authUserId || !account)
      throw new KeyringError(say('keyring.keyring-error'))
    return { ...generation.begin(authUserId), wire: account }
  }, [authUserId, account, generation])

  const write = useCallback(
    (op: Operation, path: string, method: string, body: unknown) =>
      writeAs(generation, op, path, method, body),
    [generation],
  )

  /** Wraps the keys with the login password's unlock value from now on. */
  const linkLogin = useCallback(
    async (op: Operation & { wire: WireAccount }, login: LoginSecrets) => {
      const held = requireOpen(secrets.current)
      const { e2ee, sodium } = await loadCrypto()
      const bundle: WireBundle = e2ee.rewrapWithPassword(
        sodium,
        held,
        login.unlock,
      )
      await putBundle(generation, op, op.wire, bundle)
      generation.ensureCurrent(op)
      await refresh()
    },
    [generation, refresh],
  )

  const unlock = useCallback(
    async (password: string) => {
      const op = begin()
      const { result, derived } = await openWithPassword(
        op.user,
        op.wire,
        requireEmail(email),
        password,
        checkpoint,
      )
      generation.ensureCurrent(op)
      opened(result.secrets, result.vaultVersion, result.vault)
      keep(op, result.secrets)
      // From now on the password this tab signed in with opens them (it
      // may have been changed since the keys were last wrapped).
      const login = loginFor(op.user) ?? derived
      if (login.unlock !== derived.unlock || result.needsRewrap)
        await linkLogin(op, login).catch(() => {
          // Retried on the next unlock.
        })
    },
    [begin, email, checkpoint, generation, opened, keep, linkLogin],
  )

  const recover = useCallback(
    async (recoveryKey: string, password: string) => {
      const op = begin()
      const signedIn = requireEmail(email)
      const result = await openWithRecoveryKey(
        op.user,
        op.wire,
        recoveryKey,
        checkpoint,
      )
      // The password typed here, checked with the server (it may have been
      // reset since this tab signed in).
      const login = await confirmLoginPassword(
        { id: op.user, email: signedIn },
        password,
      )
      generation.ensureCurrent(op)
      opened(result.secrets, result.vaultVersion, result.vault)
      keep(op, result.secrets)
      await linkLogin(op, login)
    },
    [begin, email, checkpoint, generation, opened, keep, linkLogin],
  )

  const prepareSetup = useCallback(
    async (password?: string): Promise<PendingSecret> => {
      if (!authUserId || !email)
        throw new KeyringError(say('keyring.keyring-error-2'))
      const op = generation.begin(authUserId)
      const login =
        loginFor(op.user) ??
        (await confirmLoginPassword({ id: op.user, email }, password ?? ''))
      generation.ensureCurrent(op)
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
          keep(op, created.secrets)
          await refresh()
        },
      }
    },
    [authUserId, email, generation, write, opened, keep, refresh],
  )

  const prepareNewRecoveryKey =
    useCallback(async (): Promise<PendingSecret> => {
      const op = begin()
      requireOpen(secrets.current)
      const { e2ee, sodium } = await loadCrypto()
      // Read again: the keys may have been locked while loading.
      const { recoveryKey, bundle } = e2ee.reissueRecoveryKey(
        sodium,
        requireOpen(secrets.current),
      )
      return {
        recoveryKey,
        commit: async () => {
          await putBundle(generation, op, op.wire, bundle)
          await refresh()
        },
      }
    }, [begin, generation, refresh])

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
      generation.ensureCurrent(op)
      const written = await writeVault({
        secrets: () => secrets.current,
        user: op.user,
        checkpoint,
        ensureCurrent: () => generation.ensureCurrent(op),
        write: (path, method, body) => write(op, path, method, body),
        remember,
        change,
      })
      // Nothing of an earlier user's is shown after a sign-out meanwhile.
      generation.ensureCurrent(op)
      const stillOpen = secrets.current === written.held
      if (stillOpen) {
        if (written.changed) vaultVersion.current = written.version
        latestVault.current = written.vault
      }
      if (stillOpen || !written.changed) setVault(written.vault)
      return written.vault
    },
    [generation, checkpoint, remember, write],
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
      setHoldingState(
        await changeHolding(
          generation,
          generation.begin(authUserId),
          hold,
          secrets.current,
        ),
      )
    },
    [authUserId, generation],
  )

  usePasskeyWrap({
    status,
    authUserId,
    account,
    secrets,
    wraps: passkeyWraps,
    generation,
    write,
  })

  const store = useKeyringStore({
    unlocked: status === 'unlocked',
    authUserId,
    account,
    secrets,
    latestVault,
    updateVault,
  })

  const readVault = useCallback(
    () => (secrets.current ? latestVault.current : undefined),
    [],
  )

  const readVaultVersion = useCallback(
    () => (secrets.current ? vaultVersion.current : undefined),
    [],
  )

  const currentUnlock = useCallback(() => secrets.current, [])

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
      readVaultVersion,
      currentUnlock,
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
      readVaultVersion,
      currentUnlock,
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
