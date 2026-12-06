/** The answer given when the records could not be read or written. */
export const unavailable = {
  status: 503,
  json: { error: 'Unavailable' },
} as const

/**
 * What the encrypted records answered. When they could not be read or
 * written (the server failed, or could not be reached), a 503 answer: the
 * page then shows its own message, not the error inside.
 */
export async function answered<TAnswer extends { status: number }>(
  ask: () => Promise<TAnswer>,
): Promise<TAnswer | typeof unavailable> {
  try {
    return await ask()
  } catch (cause) {
    console.error(cause)
    return unavailable
  }
}
