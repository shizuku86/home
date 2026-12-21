import { RecordRefused } from '../sealed-records/record-refused'
import type { SpaceRoute } from './space-route'

import { textOf } from '../text/text'
import sealedSpaceText from '../../text/sealed-space.gen'

const say = textOf(sealedSpaceText)
const unreachable = () => say('space-call.unreachable')

/**
 * Runs `work` on the records open now. A refusal keeps its message; any
 * other failure (the server failed or could not be reached, or what it
 * kept does not open) is shown as a failed connection, its cause logged.
 */
export async function spaceCall<TEngine, T>(
  route: SpaceRoute<TEngine>,
  work: (engine: TEngine) => Promise<T>,
): Promise<T> {
  const engine = await route.open()
  try {
    return await work(engine)
  } catch (cause) {
    if (cause instanceof RecordRefused) throw cause
    console.error(cause)
    throw new Error(unreachable())
  }
}
