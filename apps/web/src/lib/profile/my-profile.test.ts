import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  forgetProfile,
  knownProfile,
  refreshProfile,
  rememberProfile,
} from './my-profile'
import type { Profile } from './profile-api'

const ann: Profile = { id: 'ann', name: 'Ann', bio: '', iconUrl: null }

function answer() {
  let reply!: (profile: Profile) => void
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          reply = (profile) => resolve(Response.json(profile))
        }),
    ),
  )
  return (profile: Profile) => reply(profile)
}

afterEach(() => {
  forgetProfile()
  vi.unstubAllGlobals()
})

describe('own profile', () => {
  it('keeps a save over a read started before it', async () => {
    const reply = answer()
    const read = refreshProfile('ann')
    rememberProfile({ ...ann, name: 'Saved' })
    reply({ ...ann, name: 'Old' })
    await read
    expect(knownProfile('ann')?.name).toBe('Saved')
  })

  it('reads again after signing out and in as the same person', async () => {
    let reply = answer()
    let read = refreshProfile('ann')
    reply(ann)
    await read
    expect(knownProfile('ann')?.name).toBe('Ann')
    forgetProfile()
    expect(knownProfile('ann')).toBeUndefined()
    reply = answer()
    read = refreshProfile('ann')
    reply({ ...ann, name: 'Changed elsewhere' })
    await read
    expect(knownProfile('ann')?.name).toBe('Changed elsewhere')
  })

  it('shows nobody else’s profile', async () => {
    const reply = answer()
    const read = refreshProfile('bob')
    reply(ann)
    await read
    expect(knownProfile('bob')).toBeUndefined()
    expect(knownProfile('ann')).toBeUndefined()
  })
})
