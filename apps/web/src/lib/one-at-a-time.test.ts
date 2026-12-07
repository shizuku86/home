import { describe, expect, it } from 'vitest'

import { OneAtATime } from './one-at-a-time'

describe('OneAtATime', () => {
  it('runs tasks in turn, after failures too', async () => {
    const queue = new OneAtATime()
    const order: string[] = []
    let release = () => {}
    const first = queue.run(
      () =>
        new Promise<string>((_resolve, reject) => {
          release = () => {
            order.push('first')
            reject(new Error('failed'))
          }
        }),
    )
    const second = queue.run(async () => {
      order.push('second')
      return 2
    })
    await Promise.resolve()
    expect(order).toEqual([])
    release()
    await expect(first).rejects.toThrow('failed')
    expect(await second).toBe(2)
    expect(order).toEqual(['first', 'second'])
  })
})
