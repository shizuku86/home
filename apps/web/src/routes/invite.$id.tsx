import { createFileRoute } from '@tanstack/react-router'
import { InviteFlow } from '#/components/invite-flow'
import { ACCOUNT_INVITE } from '#/lib/invites'

export const Route = createFileRoute('/invite/$id')({ component: Invite })

function Invite() {
  const { id } = Route.useParams()
  return <InviteFlow id={id} kind={ACCOUNT_INVITE} />
}
