import { CryptoFormatError } from './sodium'

// Canonical encoding (docs/e2ee-design.md appendix A.1). Every signed,
// MACed or authenticated byte string is built here, so the Web and a future
// iOS client produce the same bytes for the same meaning, and every input
// that does not have exactly one encoding is rejected.

export type FieldType =
  | { kind: 'id' }
  | { kind: 'bytes'; length: number }
  | { kind: 'u64' }
  | { kind: 'enum'; codes: readonly number[] }
  | { kind: 'str'; maxBytes: number }
  | { kind: 'list'; of: FieldType; max: number }
  | { kind: 'struct'; fields: readonly Field[] }

export interface Field {
  name: string
  type: FieldType
}

export interface Schema {
  purpose: string
  fields: readonly Field[]
  /** The limit for the whole encoding. 1 MiB unless the appendix says otherwise. */
  maxBytes?: number
}

export type Value =
  | Uint8Array
  | bigint
  | number
  | string
  | readonly Value[]
  | { readonly [name: string]: Value }

export type Record = { readonly [name: string]: Value }

export const DEFAULT_MAX_BYTES = 1024 * 1024
const U64_MAX = (1n << 64n) - 1n
const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false })

export const idType = { kind: 'id' } as const
export const bytes32Type = { kind: 'bytes', length: 32 } as const
export const u64Type = { kind: 'u64' } as const
export function bytesType(length: number): FieldType {
  return { kind: 'bytes', length }
}
export function enumType(codes: readonly number[]): FieldType {
  return { kind: 'enum', codes }
}
export function listType(of: FieldType, max: number): FieldType {
  return { kind: 'list', of, max }
}
export function structType(fields: readonly Field[]): FieldType {
  return { kind: 'struct', fields }
}

function fail(message: string): never {
  throw new CryptoFormatError(message)
}

function lengthPrefix(length: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setUint32(0, length)
  return out
}

/** enc(x) = 4-byte big-endian length ‖ x */
function enc(value: Uint8Array): Uint8Array[] {
  if (value.length > 0xffffffff) fail('field too long')
  return [lengthPrefix(value.length), value]
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i]! - b[i]!
  return a.length - b.length
}

function isAscii(text: string): boolean {
  return /^[\x20-\x7e]+$/.test(text)
}

function valueBytes(type: FieldType, value: Value, path: string): Uint8Array {
  switch (type.kind) {
    case 'id':
    case 'bytes': {
      const length = type.kind === 'id' ? 16 : type.length
      if (!(value instanceof Uint8Array) || value.length !== length)
        fail(`${path}: expected ${length} bytes`)
      return value
    }
    case 'u64': {
      if (typeof value !== 'bigint' || value < 0n || value > U64_MAX)
        fail(`${path}: expected an unsigned 64-bit integer`)
      const out = new Uint8Array(8)
      new DataView(out.buffer).setBigUint64(0, value)
      return out
    }
    case 'enum': {
      if (typeof value !== 'number' || !type.codes.includes(value))
        fail(`${path}: unknown enum code`)
      return Uint8Array.of(value)
    }
    case 'str': {
      if (typeof value !== 'string') fail(`${path}: expected a string`)
      if (value.normalize('NFC') !== value) fail(`${path}: not NFC`)
      const bytes = textEncoder.encode(value)
      if (bytes.length > type.maxBytes) fail(`${path}: string too long`)
      return bytes
    }
    case 'list': {
      if (!Array.isArray(value)) fail(`${path}: expected a list`)
      if (value.length > type.max) fail(`${path}: too many elements`)
      const elements = value
        .map((element: Value, i) =>
          join(enc(valueBytes(type.of, element, `${path}[${i}]`))),
        )
        .sort(compareBytes)
      for (let i = 1; i < elements.length; i++)
        if (compareBytes(elements[i - 1]!, elements[i]!) === 0)
          fail(`${path}: duplicate element`)
      return join([lengthPrefix(elements.length), ...elements])
    }
    case 'struct': {
      if (
        typeof value !== 'object' ||
        value instanceof Uint8Array ||
        Array.isArray(value)
      )
        fail(`${path}: expected a record`)
      return fieldsBytes(type.fields, value as Record, path)
    }
  }
}

function fieldsBytes(
  fields: readonly Field[],
  record: Record,
  path: string,
): Uint8Array {
  const known = new Set(fields.map((field) => field.name))
  for (const name of Object.keys(record))
    if (!known.has(name)) fail(`${path}.${name}: unknown field`)
  const parts: Uint8Array[] = []
  for (const field of fields) {
    if (!(field.name in record)) fail(`${path}.${field.name}: missing`)
    parts.push(
      ...enc(
        valueBytes(field.type, record[field.name]!, `${path}.${field.name}`),
      ),
    )
  }
  return join(parts)
}

/** 正準形式(用途, f1, f2, …) */
export function encode(schema: Schema, record: Record): Uint8Array {
  if (!isAscii(schema.purpose)) fail('purpose must be ASCII')
  const out = join([
    ...enc(textEncoder.encode(schema.purpose)),
    fieldsBytes(schema.fields, record, schema.purpose),
  ])
  if (out.length > (schema.maxBytes ?? DEFAULT_MAX_BYTES))
    fail(`${schema.purpose}: encoding too large`)
  return out
}

class Reader {
  offset = 0
  constructor(
    readonly bytes: Uint8Array,
    readonly path: string,
  ) {}

  /** Reads one enc(x) and returns x. */
  next(): Uint8Array {
    if (this.offset + 4 > this.bytes.length) fail(`${this.path}: truncated`)
    const length = new DataView(
      this.bytes.buffer,
      this.bytes.byteOffset + this.offset,
      4,
    ).getUint32(0)
    this.offset += 4
    if (this.offset + length > this.bytes.length)
      fail(`${this.path}: truncated`)
    const value = this.bytes.slice(this.offset, this.offset + length)
    this.offset += length
    return value
  }

  end() {
    if (this.offset !== this.bytes.length) fail(`${this.path}: trailing bytes`)
  }
}

function readValue(type: FieldType, bytes: Uint8Array, path: string): Value {
  switch (type.kind) {
    case 'id':
    case 'bytes': {
      const length = type.kind === 'id' ? 16 : type.length
      if (bytes.length !== length) fail(`${path}: expected ${length} bytes`)
      return bytes
    }
    case 'u64': {
      if (bytes.length !== 8) fail(`${path}: expected 8 bytes`)
      return new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0)
    }
    case 'enum': {
      if (bytes.length !== 1 || !type.codes.includes(bytes[0]!))
        fail(`${path}: unknown enum code`)
      return bytes[0]!
    }
    case 'str': {
      if (bytes.length > type.maxBytes) fail(`${path}: string too long`)
      let text: string
      try {
        text = textDecoder.decode(bytes)
      } catch {
        fail(`${path}: invalid UTF-8`)
      }
      if (text.normalize('NFC') !== text) fail(`${path}: not NFC`)
      return text
    }
    case 'list': {
      if (bytes.length < 4) fail(`${path}: truncated`)
      const count = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0)
      if (count > type.max) fail(`${path}: too many elements`)
      const reader = new Reader(bytes.subarray(4), path)
      const values: Value[] = []
      let previous: Uint8Array | null = null
      for (let i = 0; i < count; i++) {
        const start = reader.offset
        const element = reader.next()
        const encoded = reader.bytes.subarray(start, reader.offset)
        if (previous && compareBytes(previous, encoded) >= 0)
          fail(`${path}: elements not in canonical order or duplicated`)
        previous = encoded
        values.push(readValue(type.of, element, `${path}[${i}]`))
      }
      reader.end()
      return values
    }
    case 'struct':
      return readFields(type.fields, new Reader(bytes, path))
  }
}

function readFields(fields: readonly Field[], reader: Reader): Record {
  const record: { [name: string]: Value } = {}
  for (const field of fields)
    record[field.name] = readValue(
      field.type,
      reader.next(),
      `${reader.path}.${field.name}`,
    )
  reader.end()
  return record
}

/** Parses an encoding of `schema`, rejecting anything that is not exactly canonical. */
export function decode(schema: Schema, bytes: Uint8Array): Record {
  if (bytes.length > (schema.maxBytes ?? DEFAULT_MAX_BYTES))
    fail(`${schema.purpose}: encoding too large`)
  const reader = new Reader(bytes, schema.purpose)
  const purpose = reader.next()
  if (compareBytes(purpose, textEncoder.encode(schema.purpose)) !== 0)
    fail(`${schema.purpose}: wrong purpose`)
  return readFields(schema.fields, reader)
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The 16 bytes of a UUID string, for `id` fields. */
export function uuidBytes(uuid: string): Uint8Array {
  if (!UUID_PATTERN.test(uuid)) fail('invalid UUID')
  const hex = uuid.replaceAll('-', '')
  return Uint8Array.from({ length: 16 }, (_, i) =>
    parseInt(hex.slice(i * 2, i * 2 + 2), 16),
  )
}

export function uuidString(bytes: Uint8Array): string {
  if (bytes.length !== 16) fail('invalid UUID bytes')
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
