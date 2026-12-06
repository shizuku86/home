import { describe, expect, it } from 'vitest'

import { sqliteD1 } from './testing/sqlite-d1'

// Migration 0046 (docs/accounts-design.md 7.2) on rows made before it:
// nothing is lost, and every audience has its persona.

const tables = [
  'user_key',
  'follow',
  'audience',
  'audience_member',
  'sealed_item',
  'owner_index',
]

function seed(db: ReturnType<typeof sqliteD1>['db']) {
  for (const id of ['owner', 'friend'])
    db.prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`).run(
      id,
      id,
      `${id}@example.invalid`,
    )
  for (const id of ['owner', 'friend'])
    db.prepare(
      `INSERT INTO user_key VALUES (?, 1, 'sp', 'rp', 1, 'sig', 1, NULL)`,
    ).run(id)
  db.prepare(`INSERT INTO follow VALUES ('friend', 'owner', 2, 1, 2)`).run()
  for (const id of ['own', 'followers'])
    db.prepare(
      `INSERT INTO audience (id, owner_id, version, write_epoch,
        readable_epochs, statement, signature, created_at, updated_at)
      VALUES (?, 'owner', 1, 1, '1', 'st', 'sig', 1, 1)`,
    ).run(id)
  for (const [audience, member] of [
    ['own', 'owner'],
    ['followers', 'owner'],
    ['followers', 'friend'],
  ])
    db.prepare(
      `INSERT INTO audience_member VALUES (?, 1, ?, 'wk', 'sig', 1)`,
    ).run(audience, member)
  db.prepare(
    `INSERT INTO sealed_item (id, owner_id, kind, audience_id, epoch, version,
      state, content_id, wrap_nonce, wrapped_data_key, content_nonce,
      ciphertext, updated_at)
    VALUES ('item', 'owner', 1, 'own', 1, 1, 1, 'c', 'n', 'k', 'n', 'x', 1)`,
  ).run()
  db.prepare(
    `INSERT INTO owner_index VALUES ('own', 1, 1, 'n', 'body', 'sig', 1)`,
  ).run()
}

function counts(db: ReturnType<typeof sqliteD1>['db']) {
  return Object.fromEntries(
    tables.map((table) => [
      table,
      (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number })
        .n,
    ]),
  )
}

describe('migration 0046: keys, follows and audiences of personas', () => {
  it('keeps every row, and gives each audience its persona', () => {
    const sqlite = sqliteD1({ before: '0046' })
    seed(sqlite.db)
    const before = counts(sqlite.db)
    expect(Object.values(before).every((n) => n > 0)).toBe(true)
    sqlite.migrateRest()
    expect(counts(sqlite.db)).toEqual(before)
    expect(
      sqlite.db
        .prepare(`SELECT id, persona_id FROM audience ORDER BY id`)
        .all(),
    ).toEqual([
      { id: 'followers', persona_id: 'owner' },
      { id: 'own', persona_id: 'owner' },
    ])
    expect(sqlite.db.prepare(`PRAGMA foreign_key_check`).all()).toEqual([])
  })

  it('fills the persona of a new audience, and refuses IDs with no persona', () => {
    const sqlite = sqliteD1()
    seed(sqlite.db)
    expect(
      sqlite.db
        .prepare(`SELECT persona_id FROM audience WHERE id = 'own'`)
        .get(),
    ).toEqual({ persona_id: 'owner' })
    expect(() =>
      sqlite.db
        .prepare(`INSERT INTO follow VALUES ('nobody', 'owner', 1, 1, NULL)`)
        .run(),
    ).toThrow(/FOREIGN KEY/)
  })

  it('deletes the rows of a persona with it, and nothing of other personas', () => {
    const sqlite = sqliteD1()
    seed(sqlite.db)
    sqlite.db
      .prepare(
        `INSERT INTO persona (id, user_id, handle, name, created_at, updated_at)
        VALUES ('second', 'owner', 'second', 'second', 1, 1)`,
      )
      .run()
    sqlite.db
      .prepare(`INSERT INTO follow VALUES ('second', 'friend', 1, 1, NULL)`)
      .run()
    sqlite.db.prepare(`DELETE FROM persona WHERE id = 'second'`).run()
    expect(counts(sqlite.db)).toMatchObject({
      follow: 1,
      audience: 2,
      sealed_item: 1,
    })
  })
})

describe('migration 0047: every persona has an ID', () => {
  it('gives one to those without, keeps the others, and refuses none', () => {
    const sqlite = sqliteD1({ before: '0047' })
    for (const id of ['owner', 'friend'])
      sqlite.db
        .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
        .run(id, id, `${id}@example.invalid`)
    sqlite.db
      .prepare(`UPDATE persona SET handle = 'kept_1' WHERE id = 'friend'`)
      .run()
    sqlite.migrateRest()
    const rows = sqlite.db
      .prepare(`SELECT id, handle FROM persona ORDER BY id`)
      .all() as { id: string; handle: string }[]
    expect(rows).toEqual([
      { id: 'friend', handle: 'kept_1' },
      { id: 'owner', handle: expect.stringMatching(/^u[0-9a-f]{10}$/) },
    ])
    // A new user's first persona gets one too.
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES ('new', 'n', 'n@x')`)
      .run()
    expect(
      sqlite.db.prepare(`SELECT handle FROM persona WHERE id = 'new'`).get(),
    ).toEqual({ handle: expect.stringMatching(/^u[0-9a-f]{10}$/) })
    expect(() =>
      sqlite.db
        .prepare(`UPDATE persona SET handle = NULL WHERE id = 'owner'`)
        .run(),
    ).toThrow(/handle is required/)
    expect(() =>
      sqlite.db
        .prepare(
          `INSERT INTO persona (id, user_id, name, created_at, updated_at)
          VALUES ('x', 'owner', 'x', 1, 1)`,
        )
        .run(),
    ).toThrow(/handle is required/)
  })
})
