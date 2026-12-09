import { afterEach, describe, expect, it, vi } from 'vitest'

import { startBarcodeCamera } from './start-barcode-camera'

type Callback = (result: unknown) => void
const camera = vi.hoisted(() => ({
  callback: undefined as Callback | undefined,
  started: undefined as ((controls: { stop: () => void }) => void) | undefined,
  failed: undefined as ((cause: unknown) => void) | undefined,
}))

vi.mock('@zxing/browser', () => ({
  BrowserMultiFormatReader: class {
    decodeFromConstraints(_: unknown, __: unknown, callback: Callback) {
      camera.callback = callback
      return new Promise((resolve, reject) => {
        camera.started = resolve
        camera.failed = reject
      })
    }
  },
}))

const result = (text: string, addOn?: string) => ({
  getText: () => text,
  getResultMetadata: () => new Map(addOn ? [[7, addOn]] : []),
})

const starting = () => vi.waitFor(() => expect(camera.started).toBeDefined())

afterEach(() => {
  camera.callback = camera.started = camera.failed = undefined
})

describe('startBarcodeCamera', () => {
  it('passes on what it reads, with a 5-digit add-on', async () => {
    const read = vi.fn()
    startBarcodeCamera({} as HTMLVideoElement, read, vi.fn())
    await starting()
    camera.started!({ stop: vi.fn() })
    camera.callback!(result('491-2099-7026-1', '01000'))
    camera.callback!(result('9784000000000', '1'))
    expect(read.mock.calls).toEqual([
      [{ code: '491209970261', addOn: '01000' }],
      [{ code: '9784000000000', addOn: null }],
    ])
  })

  it('stops a camera closed while starting, passing nothing on', async () => {
    const read = vi.fn()
    const stop = startBarcodeCamera({} as HTMLVideoElement, read, vi.fn())
    await starting()
    stop()
    camera.callback!(result('9784000000000'))
    const controls = { stop: vi.fn() }
    camera.started!(controls)
    await vi.waitFor(() => expect(controls.stop).toHaveBeenCalled())
    expect(read).not.toHaveBeenCalled()
  })

  it('says so when the camera cannot start, unless closed', async () => {
    const failed = vi.fn()
    startBarcodeCamera({} as HTMLVideoElement, vi.fn(), failed)
    await starting()
    camera.failed!(new Error('no camera'))
    await vi.waitFor(() => expect(failed).toHaveBeenCalledOnce())

    camera.started = camera.failed = undefined
    const quiet = vi.fn()
    const stop = startBarcodeCamera({} as HTMLVideoElement, vi.fn(), quiet)
    await starting()
    stop()
    camera.failed!(new Error('no camera'))
    await new Promise((resolve) => setTimeout(resolve))
    expect(quiet).not.toHaveBeenCalled()
  })
})
