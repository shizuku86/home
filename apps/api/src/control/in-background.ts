/**
 * Lets `work` finish after the answer is sent; its failure is dropped (a
 * device not told reads the state again when it opens).
 */
export function inBackground(
  c: { executionCtx: { waitUntil: (p: Promise<unknown>) => void } },
  work: Promise<unknown>,
) {
  const done = work.catch(() => undefined)
  try {
    c.executionCtx.waitUntil(done)
  } catch {
    // No execution context (tests): it runs on its own.
  }
}
