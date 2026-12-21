import { SegmentedControl } from '#/components/ui/segmented-control'
import type { useActingAccount } from '#/lib/acting-account'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
/** Which account follows and accepts: shown once an account is added. */
export function AccountSwitcher({
  account,
}: {
  account: ReturnType<typeof useActingAccount>
}) {
  const added = account.personas?.filter((p) => !p.first) ?? []
  const main = account.personas?.find((p) => p.first)
  if (!main || added.length === 0) return null
  return (
    <section className="mt-6" aria-label={say('account-switcher.label')}>
      <SegmentedControl
        label={say('account-switcher.label')}
        options={[main, ...added].map((p) => ({
          value: p.id,
          label: p.name,
        }))}
        value={account.acting ?? main.id}
        onChange={(id) => account.choose(id === main.id ? undefined : id)}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        {say('account-switcher.p')}
      </p>
    </section>
  )
}
