/** The parts of the encrypted store the library uses. */
export interface LibraryStore {
  readAudience: (audienceId: string) => Promise<{
    items: {
      id: string
      kind: number
      version: bigint
      state: number
      json: string
    }[]
    problems: { missing: string[]; mismatched: string[]; unlisted: string[] }
    latestIndex?: { epoch: string; version: string }
  }>
  writeItems: (
    audienceId: string,
    writes: {
      kind: 1
      id?: string
      json?: string
      expectedVersion?: bigint
    }[],
  ) => Promise<string[]>
}
