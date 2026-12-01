import { expect, it } from 'vitest'
import * as e2ee from './index'

it('does not export the fixed-nonce sealing variants', () => {
  expect(Object.keys(e2ee).filter((name) => name.endsWith('Fixed'))).toEqual([])
  expect(e2ee.sealVault.length).toBe(4)
})
