import { describe, expect, it } from 'vitest'

import type { PhotoCipher, SealedBlobs } from '../photos/photo-types'
import { memoryStore } from '../sealed-records/memory-store.testing'
import { MonologueTampered } from './monologue-errors'
import { RecordRefused } from '#/lib/sealed-records/record-refused'
import type { POST_KIND } from './monologue-types'
import { maxPostBytes } from './post-history'
import { parseStoredPost } from './parse-stored-post'
import { postThreads } from './post-thread'
import { postTimeText } from './post-time'
import { createSealedMonologue } from './sealed-monologue'

// The ひとりごと posts over an in-memory store with the encrypted store's
// versioning, and a cipher that only marks its bytes.

const cipher: PhotoCipher = {
  seal: (bytes, ad) => ({
    key: 'k',
    data: new Uint8Array([...new TextEncoder().encode(ad), 0, ...bytes]),
  }),
  open: (_key, data, ad) => data.slice(new TextEncoder().encode(ad).length + 1),
}

const png = new Blob(
  [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  { type: 'image/png' },
)

function monologueOver(
  memory = memoryStore<typeof POST_KIND>(),
  store = memory.store,
) {
  let clock = Date.parse('2026-12-21T09:00:00Z')
  let ids = 0
  const blobs = new Map<string, Uint8Array>()
  const blobStore: SealedBlobs = {
    put: async (id, bytes) => {
      blobs.set(id, bytes)
    },
    get: async (id) => blobs.get(id)!,
    remove: async (id) => {
      blobs.delete(id)
    },
  }
  const monologue = createSealedMonologue({
    store,
    audienceId: 'a',
    blobs: blobStore,
    cipher,
    now: () => clock,
    newId: () => `p${++ids}`,
  })
  return {
    memory,
    monologue,
    blobs,
    tick: () => {
      clock += 60_000
    },
  }
}

describe('posts', () => {
  it('lists the newest first, keeping the text as written', async () => {
    const { monologue, tick } = monologueOver()
    await monologue.post({ text: '一つめ' })
    tick()
    await monologue.post({ text: '  二つめ\n\n改行も  ' })
    const posts = await monologue.list()
    expect(posts.map((p) => p.text)).toEqual(['  二つめ\n\n改行も  ', '一つめ'])
    expect(posts[1].createdAt).toBe('2026-12-21T09:00:00.000Z')
  })

  it('refuses what is not text or longer than 2,000 characters', async () => {
    const { monologue } = monologueOver()
    await expect(monologue.post({ text: 1 })).rejects.toThrow(RecordRefused)
    await expect(monologue.post({ text: 'あ'.repeat(2001) })).rejects.toThrow(
      RecordRefused,
    )
    // An emoji counts as one.
    await monologue.post({ text: '😀'.repeat(2000) })
    // A post of photos only has no text.
    await monologue.post({ text: '' })
    expect(await monologue.list()).toHaveLength(2)
  })

  it('edits the text unless another screen changed it', async () => {
    const { monologue, tick } = monologueOver()
    const first = await monologue.post({ text: 'まえ' })
    tick()
    const edited = await monologue.edit(first, { text: 'あと' })
    expect(edited.text).toBe('あと')
    expect(edited.createdAt).toBe(first.createdAt)
    expect(edited.updatedAt).not.toBe(first.updatedAt)
    // Seen before the edit: refused, nothing written over.
    await expect(monologue.edit(first, { text: '古い' })).rejects.toThrow(
      '別の画面',
    )
    // A photo added meanwhile does not stand in the way.
    await monologue.addPhoto(first.id, png)
    expect((await monologue.edit(edited, { text: '3' })).text).toBe('3')
    await expect(
      monologue.edit({ id: 'nope', text: '' }, { text: 'x' }),
    ).rejects.toThrow('見つかりません')
  })

  it('keeps photos encrypted, up to six, and drops them with the post', async () => {
    const { monologue, blobs } = monologueOver()
    const post = await monologue.post({ text: '' })
    for (let i = 0; i < 6; i++) await monologue.addPhoto(post.id, png)
    await expect(monologue.addPhoto(post.id, png)).rejects.toThrow('6枚')
    await expect(
      monologue.addPhoto(post.id, new Blob(['<svg/>'])),
    ).rejects.toThrow('使えません')
    expect(blobs.size).toBe(6)
    const [listed] = await monologue.list()
    expect(listed.photos[0].url).toBe(
      `sealed-photo:${post.id}/${listed.photos[0].id}`,
    )
    await monologue.removePhoto(post.id, listed.photos[0].id)
    // Already gone counts as removed.
    await monologue.removePhoto(post.id, listed.photos[0].id)
    // What it was before is kept in its history, bytes and all.
    expect(blobs.size).toBe(6)
    const [now] = await monologue.list()
    await monologue.remove(now)
    expect(await monologue.list()).toEqual([])
    expect(blobs.size).toBe(0)
  })

  it('writes a post sent again with its id only once', async () => {
    const { monologue } = monologueOver()
    const first = await monologue.post({ id: 'mine', text: 'x' })
    const again = await monologue.post({ id: 'mine', text: 'x' })
    expect(again).toEqual(first)
    expect(await monologue.list()).toHaveLength(1)
  })

  it('keeps a photo whose write went through with its answer lost', async () => {
    const memory = memoryStore<typeof POST_KIND>()
    let lose = false
    const { monologue, blobs } = monologueOver(memory, {
      ...memory.store,
      writeItems: async (audience, writes) => {
        const written = await memory.store.writeItems(audience, writes)
        if (lose) {
          lose = false
          throw new Error('the answer was lost')
        }
        return written
      },
    })
    const post = await monologue.post({ text: '' })
    lose = true
    const photo = await monologue.addPhoto(post.id, png)
    expect(blobs.has(photo.id)).toBe(true)
    expect((await monologue.list())[0].photos).toEqual([photo])
  })

  it('deletes only the post as it was seen', async () => {
    const { monologue, tick } = monologueOver()
    const post = await monologue.post({ text: 'x' })
    tick()
    await monologue.edit(post, { text: 'y' })
    await expect(monologue.remove(post)).rejects.toThrow('別の画面')
    expect(await monologue.list()).toHaveLength(1)
  })

  it('uses nothing the server altered or that is not a post', async () => {
    const memory = memoryStore<typeof POST_KIND>()
    const { monologue } = monologueOver(memory)
    await monologue.post({ text: 'x' })
    memory.tamper({ missing: ['p1'], mismatched: [], unlisted: [] })
    await expect(monologue.list()).rejects.toThrow(MonologueTampered)
    memory.tamper({ missing: [], mismatched: [], unlisted: [] })
    memory.items.set('p9', {
      kind: 16,
      version: 1n,
      state: 1,
      json: JSON.stringify({ schema: 1, text: 'x', photos: 'no' }),
    })
    await expect(monologue.list()).rejects.toThrow(MonologueTampered)
  })
})

describe('history', () => {
  it('keeps what a post was before each edit, and when it was written', async () => {
    const { monologue, tick } = monologueOver()
    const first = await monologue.post({ text: '1' })
    expect(first.history).toEqual([])
    tick()
    const second = await monologue.edit(first, { text: '2' })
    tick()
    // The same text is no edit.
    await monologue.edit(second, { text: '2' })
    const third = await monologue.edit(second, { text: '3' })
    expect(third.text).toBe('3')
    expect(third.history).toEqual([
      { text: '1', photos: [], at: first.createdAt },
      { text: '2', photos: [], at: second.updatedAt },
    ])
    expect((await monologue.list())[0]).toEqual(third)
  })

  it('makes one entry of an edit with its photos, and none of a new post', async () => {
    const { monologue, blobs, tick } = monologueOver()
    const post = await monologue.post({ text: 'a' })
    const old = await monologue.addPhoto(post.id, png)
    expect((await monologue.list())[0].history).toEqual([])
    tick()
    await monologue.edit(post, { text: 'b', revision: 'e1' })
    await monologue.removePhoto(post.id, old.id, 'e1')
    const added = await monologue.addPhoto(post.id, png, 'e1')
    let [now] = await monologue.list()
    expect(now.photos).toEqual([added])
    expect(now.history).toEqual([
      { text: 'a', photos: [old], at: post.createdAt },
    ])
    // A photo taken out is still opened from the history.
    expect(blobs.has(old.id)).toBe(true)
    await expect(monologue.photoUrl(old.url)).resolves.toMatch(/^blob:/)
    // Photos alone are an edit too.
    await monologue.removePhoto(post.id, added.id, 'e2')
    ;[now] = await monologue.list()
    expect(now.history).toHaveLength(2)
    expect(now.history[1].photos).toEqual([added])
    // Deleted with the post.
    await monologue.remove(now)
    expect(blobs.size).toBe(0)
  })

  it('takes an edit sent again after its answer was lost as done', async () => {
    const { monologue } = monologueOver()
    const post = await monologue.post({ text: 'a' })
    await monologue.edit(post, { text: 'b', revision: 'e1' })
    const again = await monologue.edit(post, { text: 'b', revision: 'e1' })
    expect(again.history).toHaveLength(1)
  })

  it('refuses an edit once the history is full, dropping nothing', async () => {
    const memory = memoryStore<typeof POST_KIND>()
    const { monologue } = monologueOver(memory)
    const text = 'あ'.repeat(2000)
    memory.items.set('full', {
      kind: 16,
      version: 1n,
      state: 1,
      json: JSON.stringify({
        schema: 1,
        text,
        photos: [],
        history: Array.from({ length: maxPostBytes / 6000 }, () => ({
          id: 'e',
          text,
          photos: [],
          at: 1,
        })),
        createdAt: 1,
        updatedAt: 1,
      }),
    })
    const [post] = await monologue.list()
    await expect(monologue.edit(post, { text: 'x' })).rejects.toThrow(
      '履歴がいっぱい',
    )
    expect((await monologue.list())[0]).toEqual(post)
  })

  it('refuses a stored history or mark that is not readable', () => {
    const stored = {
      schema: 1,
      text: 'a',
      photos: [],
      createdAt: 1,
      updatedAt: 1,
    }
    const read = (more: object) => () =>
      parseStoredPost(JSON.stringify({ ...stored, ...more }))
    expect(read({ marks: { liked: 5 } })().marks).toEqual({ liked: 5 })
    for (const more of [
      { history: 'no' },
      { history: [null] },
      { history: [{ id: 'e', text: 'a', photos: 'no', at: 1 }] },
      { history: [{ id: 'e', text: 'a', photos: [] }] },
      { marks: 1 },
      { marks: null },
      { marks: { liked: 'yes' } },
    ])
      expect(read(more)).toThrow(MonologueTampered)
  })
})

describe('marks', () => {
  it('puts a mark on and takes it off, which is no edit', async () => {
    const { monologue, tick } = monologueOver()
    const a = await monologue.post({ text: 'a' })
    tick()
    const b = await monologue.post({ text: 'b' })
    tick()
    await monologue.mark(b.id, 'liked', true)
    tick()
    await monologue.mark(a.id, 'liked', true)
    await monologue.mark(a.id, 'bookmarked', true)
    // Already so: when it was put on stays.
    tick()
    await monologue.mark(b.id, 'liked', true)
    let threads = postThreads(await monologue.list())
    expect(threads.marked('liked').map((p) => p.text)).toEqual(['a', 'b'])
    expect(threads.marked('bookmarked').map((p) => p.text)).toEqual(['a'])
    expect(threads.get(a.id)).toMatchObject({
      history: [],
      updatedAt: a.updatedAt,
    })
    await monologue.mark(a.id, 'liked', false)
    threads = postThreads(await monologue.list())
    expect(threads.marked('liked').map((p) => p.text)).toEqual(['b'])
    expect(threads.get(a.id)!.marks.bookmarked).toBeDefined()
    // An edit keeps the marks; one seen before a mark is still deleted.
    expect((await monologue.edit(a, { text: 'c' })).marks.bookmarked).toBe(
      threads.get(a.id)!.marks.bookmarked,
    )
    await monologue.remove(b)
    await expect(monologue.mark(b.id, 'liked', true)).rejects.toThrow(
      '見つかりません',
    )
  })
})

describe('postTimeText', () => {
  it('names the day and time, and the year only when not this one', () => {
    const now = new Date(2026, 11, 21, 12)
    expect(postTimeText(new Date(2026, 11, 21, 18, 4).toISOString(), now)).toBe(
      '12月21日（月）18:04',
    )
    expect(postTimeText(new Date(2025, 0, 2, 7, 30).toISOString(), now)).toBe(
      '2025年1月2日（木）7:30',
    )
  })
})

describe('replies', () => {
  it('answers a post still there, once, and keeps the answer through edits', async () => {
    const { monologue, tick } = monologueOver()
    const first = await monologue.post({ text: '朝' })
    tick()
    const reply = await monologue.post({
      id: 'r1',
      text: '昼',
      replyTo: first.id,
    })
    expect(reply.replyTo).toBe(first.id)
    // Sent again (its answer was lost): the same answer, not a second one.
    await monologue.post({ id: 'r1', text: '昼', replyTo: first.id })
    expect(await monologue.list()).toHaveLength(2)
    tick()
    expect((await monologue.edit(reply, { text: '夕' })).replyTo).toBe(first.id)
    await expect(
      monologue.post({ text: 'x', replyTo: 'nope' }),
    ).rejects.toThrow('返信先')
    await expect(monologue.post({ text: 'x', replyTo: 1 })).rejects.toThrow(
      RecordRefused,
    )
  })

  it('reads a stored answer, and refuses one that names no post', () => {
    const stored = {
      schema: 1,
      text: 'a',
      photos: [],
      createdAt: 1,
      updatedAt: 1,
    }
    expect(parseStoredPost(JSON.stringify(stored)).replyTo).toBeUndefined()
    expect(
      parseStoredPost(JSON.stringify({ ...stored, replyTo: 'p1' })).replyTo,
    ).toBe('p1')
    expect(() =>
      parseStoredPost(JSON.stringify({ ...stored, replyTo: '' })),
    ).toThrow(MonologueTampered)
    expect(() =>
      parseStoredPost(JSON.stringify({ ...stored, replyTo: 'a/b' })),
    ).toThrow(MonologueTampered)
  })

  it('hangs answers under their post, and lets an orphan stand alone', async () => {
    const { monologue, tick } = monologueOver()
    const root = await monologue.post({ text: '1' })
    tick()
    const a = await monologue.post({ text: '2', replyTo: root.id })
    tick()
    const b = await monologue.post({ text: '3', replyTo: root.id })
    tick()
    const deep = await monologue.post({ text: '4', replyTo: a.id })
    tick()
    const other = await monologue.post({ text: '5' })
    let threads = postThreads(await monologue.list())
    expect(threads.roots.map((p) => p.text)).toEqual(['5', '1'])
    expect(threads.repliesOf(root.id).map((p) => p.text)).toEqual(['2', '3'])
    expect(threads.ancestorsOf(deep.id).map((p) => p.text)).toEqual(['1', '2'])
    expect(threads.ancestorsOf(other.id)).toEqual([])
    expect(threads.answersGone(b)).toBe(false)

    // The first post deleted: its answers stay, each now on its own.
    await monologue.remove(
      (await monologue.list()).find((p) => p.id === root.id)!,
    )
    threads = postThreads(await monologue.list())
    expect(threads.roots.map((p) => p.text)).toEqual(['5', '3', '2'])
    expect(threads.answersGone(threads.get(a.id)!)).toBe(true)
    expect(threads.ancestorsOf(deep.id).map((p) => p.text)).toEqual(['2'])
  })
})
