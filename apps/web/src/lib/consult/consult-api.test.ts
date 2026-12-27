import { expect, it } from 'vitest'

import { readAnswer } from './consult-api'

/** The bytes in pieces of `size`, cutting lines and characters anywhere. */
const inPieces = (text: string, size: number) => {
  const bytes = new TextEncoder().encode(text)
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size)
        controller.enqueue(bytes.slice(i, i + size))
      controller.close()
    },
  })
}

const lines = (...events: object[]) =>
  events.map((event) => `${JSON.stringify(event)}\n`).join('')

it('reads the text and the end however the bytes are cut', async () => {
  const sent = lines(
    { type: 'text', text: '睡眠は\n' },
    { type: 'text', text: '7時間です' },
    { type: 'end', how: 'done' },
  )
  for (const size of [1, 2, 5, 1000]) {
    let text = ''
    expect(await readAnswer(inPieces(sent, size), (t) => (text += t))).toBe(
      'done',
    )
    expect(text).toBe('睡眠は\n7時間です')
  }
})

it('has failed when it stops without its end', async () => {
  const sent = lines({ type: 'text', text: 'a' })
  expect(await readAnswer(inPieces(sent, 3), () => undefined)).toBe('failed')
})
