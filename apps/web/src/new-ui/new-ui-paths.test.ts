import { describe, expect, it } from 'vitest'
import { inNewUi } from './new-ui-paths'

describe('the new UI’s pages', () => {
  it('are /new and under it only', () => {
    expect(inNewUi('/new')).toBe(true)
    expect(inNewUi('/new/sleep')).toBe(true)
    expect(inNewUi('/newsletter')).toBe(false)
    expect(inNewUi('/')).toBe(false)
  })
})
