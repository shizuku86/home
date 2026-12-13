import { describe, expect, it } from 'vitest'

import { takenText } from './taken-text'

describe('when this PC takes the night settings', () => {
  it('says it in words', () => {
    expect(takenText({ kind: 'now' })).toBe(
      'このPCでは、いまの設定が効いています。',
    )
    expect(takenText({ kind: 'from', at: '2026-12-14T22:05:00' })).toBe(
      'このPCでは、制限を緩める変更が 12月14日 22:05 から効きます。それまでは前の設定のままです。',
    )
    expect(takenText({ kind: 'none' })).toBeUndefined()
  })
})
