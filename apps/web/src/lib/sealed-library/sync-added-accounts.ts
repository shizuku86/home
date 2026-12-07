/**
 * Syncs each added account's followers and shelf. A failure is tried again
 * later (`incomplete`), and an account the server no longer has (403) is
 * skipped, except for `required`, whose failure is thrown.
 */
export async function syncAddedAccounts({
  personas,
  sync,
  required,
}: {
  personas: { id: string; hasAudience: boolean; sleep?: boolean }[]
  sync: (
    persona: string,
    hasAudience: boolean,
    sleep: boolean,
  ) => Promise<{ incomplete: boolean }>
  required?: string
}) {
  let incomplete = false
  for (const { id, hasAudience, sleep } of personas) {
    try {
      const result = await sync(id, hasAudience, sleep ?? false)
      incomplete ||= result.incomplete
    } catch (cause) {
      if (id === required) throw cause
      if ((cause as { status?: number }).status !== 403) incomplete = true
    }
  }
  if (required && !personas.some((p) => p.id === required))
    throw new Error('the account is not in the vault')
  return { incomplete }
}
