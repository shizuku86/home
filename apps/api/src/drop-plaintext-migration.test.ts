/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { sqliteD1 } from './testing/sqlite-d1'

// Migration 0050 drops the records from before end-to-end encryption and
// what moved them out (docs/e2ee-design.md 5.1.7), even with rows left.

const tables = (sqlite: ReturnType<typeof sqliteD1>) =>
  (
    sqlite.db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\'`,
      )
      .all() as { name: string }[]
  )
    .map((row) => row.name)
    .sort()

it('leaves only the tables in use, rows or not', () => {
  const sqlite = sqliteD1({ before: '0050' })
  sqlite.db
    .prepare(
      `INSERT INTO user (id, name, email) VALUES ('u', 'u', 'u@example.invalid')`,
    )
    .run()
  sqlite.db
    .prepare(`INSERT INTO login_derived (user_id, derived_at) VALUES ('u', 1)`)
    .run()
  sqlite.db
    .prepare(
      `INSERT INTO sleep_sealed (user_id, audience_id, sealed_at) VALUES ('u', 'a', 1)`,
    )
    .run()
  sqlite.migrateRest()
  expect(tables(sqlite)).toEqual([
    'account',
    'assistant_grant',
    'assistant_token',
    'audience',
    'audience_member',
    'consult_usage',
    'device_control',
    'follow',
    'inbox_item',
    'inbox_token',
    'invite',
    'key_bundle',
    'owner_index',
    'passkey',
    'passkey_unlock',
    'persona',
    'public_shelf',
    'push_device',
    'sealed_blob',
    'sealed_item',
    'sealed_space',
    'session',
    'user',
    'user_key',
    'vault',
    'verification',
    'write_guard',
  ])
})

it('resets staging with the tables that are left', () => {
  const sqlite = sqliteD1()
  const reset = readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'scripts', 'reset-staging.sql'),
    'utf8',
  )
  expect(() => sqlite.db.exec(reset)).not.toThrow()
})
