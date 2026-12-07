/** The parts of the encrypted store (docs/e2ee-design.md stage 3) the records use. */
export interface SealedStore<TKind extends number = number> {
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
      kind: TKind
      id?: string
      json?: string
      expectedVersion?: bigint
    }[],
  ) => Promise<string[]>
}
