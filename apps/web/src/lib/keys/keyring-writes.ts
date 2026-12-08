import type { WireAccount, WireBundle } from '@shizuku86/e2ee'

import { api } from './keys-api'
import type { Operation, UserGeneration } from './user-generation'

/**
 * Sends a write for `op`'s user. It is checked just before sending and
 * names the user to the API, which refuses it if the session has switched
 * meanwhile (another tab signing in).
 */
export async function writeAs(
  generation: UserGeneration,
  op: Operation,
  path: string,
  method: string,
  body: unknown,
) {
  generation.ensureCurrent(op)
  await api(path, {
    method,
    headers: { 'X-Expected-User': op.user },
    body: JSON.stringify(body),
  })
  generation.ensureCurrent(op)
}

/** Replaces a bundle, naming the revision this tab read (409 if changed). */
export async function putBundle(
  generation: UserGeneration,
  op: Operation,
  wire: WireAccount,
  bundle: WireBundle,
) {
  const read = wire.bundles.find((stored) => stored.kind === bundle.kind)
  await writeAs(generation, op, '/me/bundle', 'PUT', {
    keyVersion: wire.keyVersion,
    expectedRevision: read?.revision ?? '1',
    bundle,
  })
}
