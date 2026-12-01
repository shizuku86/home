import { beforeAll, describe, expect, it } from 'vitest'
import { createAccount, fromBase64, toBase64 } from './account'
import type { WireAccount } from './account'
import {
  acceptInvitee,
  acceptInviter,
  inviteFragment,
  makeInviteProof,
  newInviteSecret,
  parseInviteFragment,
  safetyNumberOf,
} from './invite'
import { loadSodium } from './sodium'
import type { Sodium } from './sodium'

let sodium: Sodium
let inviter: WireAccount
let invitee: WireAccount
let stranger: WireAccount
const inviteId = '0b9e6a52-8f0e-4f7a-9a43-3f1c2d4e5f60'

beforeAll(async () => {
  sodium = await loadSodium()
  inviter = createAccount(
    sodium,
    'inviter',
    'inviter password',
    new Date(0),
  ).wire
  invitee = createAccount(
    sodium,
    'invitee',
    'invitee password',
    new Date(0),
  ).wire
  stranger = createAccount(
    sodium,
    'stranger',
    'stranger password',
    new Date(0),
  ).wire
})

function flow() {
  const secret = newInviteSecret(sodium)
  const link = parseInviteFragment(
    sodium,
    `#${inviteFragment(sodium, secret, inviter.signingPublicKey)}`,
  )
  const proof = makeInviteProof(sodium, {
    inviteId,
    secret: link.secret,
    inviterSigningPublicKey: inviter.signingPublicKey,
    inviteeAuthUserId: 'invitee',
    invitee,
  })
  return { secret, link, proof }
}

describe('invites (4.1)', () => {
  it('lets each side pin the other when nobody interfered', () => {
    const { secret, link, proof } = flow()
    expect(link.secret).toBe(secret)
    expect(
      acceptInviter(sodium, 'inviter', inviter, link.inviterFingerprint),
    ).toEqual({
      keyVersion: '1',
      signingPublicKey: inviter.signingPublicKey,
      receivingPublicKey: inviter.receivingPublicKey,
    })
    expect(
      acceptInvitee(sodium, {
        inviteId,
        secret,
        inviterSigningPublicKey: inviter.signingPublicKey,
        inviteeAuthUserId: 'invitee',
        invitee,
        proof,
      }).signingPublicKey,
    ).toBe(invitee.signingPublicKey)
  })

  it('makes N stop when the server hands over someone else as I', () => {
    const { link } = flow()
    expect(() =>
      acceptInviter(sodium, 'stranger', stranger, link.inviterFingerprint),
    ).toThrow(/does not match/)
    // I's real keys under another user's name fail the certificate.
    expect(() =>
      acceptInviter(sodium, 'stranger', inviter, link.inviterFingerprint),
    ).toThrow(/certificate/)
  })

  it('makes I refuse keys the server swapped in for N', () => {
    const { secret, proof } = flow()
    const base = {
      inviteId,
      secret,
      inviterSigningPublicKey: inviter.signingPublicKey,
      inviteeAuthUserId: 'invitee',
      proof,
    }
    // Someone else's keys, with their own valid certificate.
    expect(() =>
      acceptInvitee(sodium, {
        ...base,
        inviteeAuthUserId: 'stranger',
        invitee: stranger,
      }),
    ).toThrow(/does not match/)
    // Only the receiving key swapped: the certificate breaks.
    expect(() =>
      acceptInvitee(sodium, {
        ...base,
        invitee: {
          ...invitee,
          receivingPublicKey: stranger.receivingPublicKey,
        },
      }),
    ).toThrow(/certificate/)
    // The proof of another invite.
    expect(() =>
      acceptInvitee(sodium, {
        ...base,
        inviteId: '0b9e6a52-8f0e-4f7a-9a43-3f1c2d4e5f61',
        invitee,
      }),
    ).toThrow(/does not match/)
    // A proof made without `s`.
    expect(() =>
      acceptInvitee(sodium, {
        ...base,
        invitee,
        proof: toBase64(sodium, new Uint8Array(32)),
      }),
    ).toThrow(/does not match/)
  })

  it('refuses malformed fragments', () => {
    expect(() => parseInviteFragment(sodium, '#s=abc&f=def')).toThrow()
    expect(() => parseInviteFragment(sodium, '')).toThrow()
  })

  it('gives both sides the same safety number', () => {
    const forInviter = safetyNumberOf(
      sodium,
      inviter.signingPublicKey,
      invitee.signingPublicKey,
    )
    expect(forInviter).toMatch(/^(\d{5} ){11}\d{5}$/)
    expect(
      safetyNumberOf(
        sodium,
        invitee.signingPublicKey,
        inviter.signingPublicKey,
      ),
    ).toBe(forInviter)
    expect(fromBase64(sodium, invitee.signingPublicKey, 32).length).toBe(32)
  })
})
