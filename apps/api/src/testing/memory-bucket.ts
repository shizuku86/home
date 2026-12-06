// An R2 bucket for tests, in memory; `fail` makes the next calls throw.

export function memoryBucket() {
  const objects = new Map<string, Uint8Array>()
  const fail = { put: 0, list: 0 }
  return {
    objects,
    fail,
    put: async (key: string, value: Uint8Array | ArrayBuffer) => {
      if (fail.put > 0 && fail.put--) throw new Error('R2 failed')
      objects.set(key, new Uint8Array(value))
    },
    get: async (key: string) => {
      const bytes = objects.get(key)
      return bytes ? { body: new Blob([bytes]).stream() } : null
    },
    delete: async (keys: string | string[]) => {
      for (const key of [keys].flat()) objects.delete(key)
    },
    list: async ({ prefix }: { prefix: string }) => {
      if (fail.list > 0 && fail.list--) throw new Error('R2 failed')
      return {
        objects: [...objects.keys()]
          .filter((key) => key.startsWith(prefix))
          .map((key) => ({ key })),
        truncated: false,
      }
    },
  }
}
