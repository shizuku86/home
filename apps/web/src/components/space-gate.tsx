import { KeySetup } from '#/components/key-forms/key-setup'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { PageLoading } from '#/components/loading'
import { SignInRequired } from '#/components/sign-in-required'
import { authClient } from '#/lib/auth-client'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useSessionSettled } from '#/lib/session-check'
import type { SpaceRoute } from '#/lib/sealed-space/space-route'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
/**
 * Shows a page of records only once they are open (docs/e2ee-design.md
 * 9.2): to a signed-in user only; while opening, a note; with the keys
 * closed, the password (or, the very first time, making the keys).
 */
export function SpaceGate<TEngine>({
  route,
  title,
  opening,
  children,
}: {
  route: SpaceRoute<TEngine>
  /** The page's heading, shown above the password. */
  title: string
  /** Shown while the records open, such as `蔵書を開いています…`. */
  opening: string
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const settled = useSessionSettled(session)
  const status = route.useStatus()
  const keyring = useKeyring()
  if (!settled) return <PageLoading label={say('space-gate.label')} />
  if (!session.data) return <SignInRequired />
  if (status === 'opening') return <PageLoading label={opening} />
  if (status === 'locked')
    return (
      <main className="mx-auto w-full max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {keyring.status === 'error' ? (
          <FormAlert className="mt-6" message={keyring.error} />
        ) : keyring.status === 'not-set-up' ? (
          <KeySetup />
        ) : (
          <KeyUnlock />
        )}
      </main>
    )
  return children
}
