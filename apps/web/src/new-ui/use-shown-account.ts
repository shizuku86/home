import { authClient } from '#/lib/auth-client'
import { useMyProfile } from '#/lib/profile/my-profile'
import { useNewAccount } from './new-account-context'

/**
 * The account acted as, as the new UI shows it: its persona once the list
 * is read, until then the main profile or the session's name (no handle
 * yet). Undefined when signed out.
 */
export function useShownAccount() {
  const account = useNewAccount()
  const user = authClient.useSession().data?.user
  const profile = useMyProfile(user?.id)
  if (!user) return undefined
  const main = account.personas?.find((p) => p.first)
  const persona = account.personas?.find((p) => p.id === account.acting) ?? main
  return {
    user,
    /** Undefined while the accounts are read. */
    persona,
    name: persona?.name ?? profile?.name ?? user.name,
    icon: persona ? persona.iconUrl : profile?.iconUrl,
  }
}
