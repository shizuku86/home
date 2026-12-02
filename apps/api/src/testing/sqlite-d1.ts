/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// A D1Database for tests, backed by an in-memory SQLite database with every
// migration applied, so the tests run the real SQL and constraints.

type Value = string | number | bigint | null | Uint8Array

function plain(values: unknown[]): Value[] {
  return values.map((value) =>
    value === undefined
      ? null
      : typeof value === 'boolean'
        ? Number(value)
        : (value as Value),
  )
}

export function sqliteD1() {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  const dir = join(import.meta.dirname, '..', '..', 'migrations')
  for (const file of readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort())
    for (const sql of readFileSync(join(dir, file), 'utf8').split(
      '--> statement-breakpoint',
    ))
      if (sql.trim()) db.exec(sql)

  function statement(sql: string, values: Value[] = []) {
    return {
      bind: (...args: unknown[]) => statement(sql, plain(args)),
      first: async <T>() =>
        (db.prepare(sql).get(...values) as T | undefined) ?? null,
      all: async <T>() => ({ results: db.prepare(sql).all(...values) as T[] }),
      run: async () => {
        const result = db.prepare(sql).run(...values)
        return { meta: { changes: Number(result.changes) } }
      },
      // As in a D1 batch: rows for a query, the change count otherwise.
      _batch: () => {
        const prepared = db.prepare(sql)
        if (prepared.columns().length > 0)
          return { results: prepared.all(...values), meta: { changes: 0 } }
        const result = prepared.run(...values)
        return { results: [], meta: { changes: Number(result.changes) } }
      },
    }
  }
  const d1 = {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: ReturnType<typeof statement>[]) => {
      db.exec('BEGIN')
      try {
        const results = statements.map((s) => s._batch())
        db.exec('COMMIT')
        return results
      } catch (cause) {
        db.exec('ROLLBACK')
        throw cause
      }
    },
  }
  return { d1: d1 as unknown as D1Database, db }
}
