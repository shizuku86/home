import { createFileRoute } from '@tanstack/react-router'
import { InviteFlow } from '#/components/invite-flow'
import { VERIFY_LINK } from '#/lib/invites'

export const Route = createFileRoute('/verify/$id')({ component: Verify })

function Verify() {
  const { id } = Route.useParams()
  return <InviteFlow id={id} kind={VERIFY_LINK} />
}
