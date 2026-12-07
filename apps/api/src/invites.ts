// Invites: a short link that lets one new account sign up. Only the
// operator invites. The link is the whole invite (no separate code): this
// is a book database among friends, and ease of use comes first. Accounts
// trust each other's keys as the server hands them out (docs/e2ee-design.md
// 4.1).

import { createInvitesApp } from './invites/invites-app'
import { routeCreateInvite } from './invites/create-invite'
import { routeDeleteInvite } from './invites/delete-invite'
import { routeListInvites } from './invites/list-invites'
import { routeReadInvite } from './invites/read-invite'
import { routeRedeemInvite } from './invites/redeem-invite'

export const invitesApp = createInvitesApp()
routeCreateInvite(invitesApp)
routeListInvites(invitesApp)
routeDeleteInvite(invitesApp)
routeReadInvite(invitesApp)
routeRedeemInvite(invitesApp)
