import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// Resolve through the real consumers instead of testing a separate direct dependency.
const web = createRequire(new URL('../apps/web/package.json', import.meta.url))
const api = createRequire(new URL('../apps/api/package.json', import.meta.url))

for (const [name, resolveConsumer] of [
  [
    'web > react-router > router-core',
    () => {
      const router = createRequire(web.resolve('@tanstack/react-router'))
      return createRequire(router.resolve('@tanstack/router-core'))
    },
  ],
  [
    'api > better-auth > solid-js',
    () => {
      const auth = createRequire(api.resolve('better-auth'))
      // This optional peer must be installed for this security regression suite.
      return createRequire(auth.resolve('solid-js'))
    },
  ],
]) {
  describe(`seroval through ${name}`, () => {
    function consumer() {
      try {
        return resolveConsumer()
      } catch (cause) {
        throw new Error(
          `Cannot resolve ${name}. Install workspace dependencies, including the optional solid-js peer, to run this security regression suite.`,
          { cause },
        )
      }
    }

    it('resolves a patched seroval version (>=1.6.11)', () => {
      let version
      try {
        ;({ version } = consumer()('seroval/package.json'))
      } catch (cause) {
        throw new Error(
          `${name}: cannot inspect seroval/package.json; install seroval >=1.6.11 with package.json exported.`,
          { cause },
        )
      }
      expect(version).toMatch(/^\d+\.\d+\.\d+$/)
      const [major, minor, patch] = version.split('.').map(Number)
      expect(
        major > 1 ||
          (major === 1 && (minor > 6 || (minor === 6 && patch >= 11))),
        `${name} resolves vulnerable seroval ${version}; expected >=1.6.11`,
      ).toBe(true)
    })

    it('escapes script terminators in RegExp sources without changing syntax', () => {
      const { serialize, deserialize, compileJSON, toJSON } =
        consumer()('seroval')
      const pattern = new RegExp(
        '</script><script>alert(1)</script>|(?<name>book)|(?<=a)b',
        'gi',
      )
      for (const output of [serialize(pattern), compileJSON(toJSON(pattern))]) {
        expect(output.toLowerCase()).not.toContain('</script')
        const restored = deserialize(output)
        expect(restored.source).toBe(pattern.source)
        expect(restored.flags).toBe(pattern.flags)
      }
    })

    for (const transport of ['JSON', 'cross JSON']) {
      function decode(node, options = {}) {
        const { fromJSON, fromCrossJSON } = consumer()('seroval')
        return transport === 'JSON'
          ? fromJSON({ t: node, f: 127, m: [] }, options)
          : fromCrossJSON(node, { refs: new Map(), ...options })
      }

      function expectMalformed(run) {
        const { SerovalMalformedNodeError } = consumer()('seroval')
        try {
          run()
          expect.fail('malicious node was accepted')
        } catch (error) {
          expect(error.cause).toBeInstanceOf(SerovalMalformedNodeError)
        }
      }

      it(`${transport} rejects array-like element lists`, () => {
        // Small bounded length makes a regression safe to test in-process.
        expectMalformed(() => decode({ t: 9, i: 0, a: { length: 32 }, o: 0 }))
      })

      it(`${transport} rejects invalid sequence completion indices`, () => {
        // Node 35 is a sequence; s/l are its throw/done indices.
        for (const index of [-2, 0, 0.5, '0']) {
          expectMalformed(() => decode({ t: 35, i: 0, a: [], s: -1, l: index }))
        }
      })

      it(`${transport} rejects plugin callables as async iterator sources`, () => {
        let calls = 0
        const callable = () => {
          calls += 1
        }
        callable.on = callable
        const plugin = {
          tag: 'security-test',
          test: () => false,
          deserialize: () => callable,
        }
        // Node 30 rebuilds an async iterator; node 25 supplies a plugin value.
        expectMalformed(() =>
          decode(
            {
              t: 30,
              a: [
                { t: 2, s: 0 },
                { t: 25, i: 1, c: 'security-test' },
              ],
            },
            { plugins: [plugin] },
          ),
        )
        expect(calls).toBe(0)
      })
    }

    it('ignores a typed array own constructor when generating JavaScript', () => {
      const { serialize, deserialize } = consumer()('seroval')
      const bytes = new Uint8Array([1, 2, 255])
      Object.defineProperty(bytes, 'constructor', {
        value: { name: 'Uint8Array);globalThis.compromised=true;//' },
      })
      const output = serialize(bytes)
      expect(output).not.toContain('compromised')
      expect(deserialize(output)).toEqual(new Uint8Array([1, 2, 255]))
    })

    function fixture() {
      const shared = { title: '読みかけの本', count: 3 }
      return {
        items: [shared, shared],
        createdAt: new Date('2026-10-01T12:00:00.000Z'),
        tags: new Set(['book', 'saved']),
        metadata: new Map([['owner', 'test-user']]),
        optional: undefined,
        empty: null,
        enabled: true,
        pattern: /book/gi,
        bytes: new Uint8Array([0, 127, 255]),
      }
    }

    it.each([
      [
        'JavaScript',
        (value) => {
          const { serialize, deserialize } = consumer()('seroval')
          return deserialize(serialize(value))
        },
      ],
      [
        'JSON transport',
        (value) => {
          const { toJSON, fromJSON } = consumer()('seroval')
          return fromJSON(JSON.parse(JSON.stringify(toJSON(value))))
        },
      ],
    ])(
      'preserves ordinary values and shared references over %s',
      (_, roundTrip) => {
        const input = fixture()
        const output = roundTrip(input)
        expect(output).toEqual(input)
        expect(output.items[0]).toBe(output.items[1])
        expect(Object.hasOwn(output, 'optional')).toBe(true)
      },
    )
  })
}
