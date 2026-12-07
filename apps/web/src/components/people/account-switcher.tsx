import { SegmentedControl } from '#/components/ui/segmented-control'
import type { useActingAccount } from '#/lib/acting-account'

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
    <section className="mt-6" aria-label="使うアカウント">
      <SegmentedControl
        label="使うアカウント"
        options={[main, ...added].map((p) => ({
          value: p.id,
          label: p.name,
        }))}
        value={account.acting ?? main.id}
        onChange={(id) => account.choose(id === main.id ? undefined : id)}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        フォローや許可は、選んだアカウントで行います。ほかの人には、選んだアカウントだけが見えます。
      </p>
    </section>
  )
}
