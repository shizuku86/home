/** A failure of the keys API, said for the user, with its status. */
export class KeyringError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}
