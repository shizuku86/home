// Follows (docs/e2ee-design.md 4.9). Someone asks to follow; the person
// followed accepts or refuses. Only accepted followers may be given the
// key of the followee's followers audience (sealed.ts checks this), and
// ending a follow takes back the follower's grants at once.
//
// The accounts are few and invited by the operator, so every signed-in
// user sees everyone's display name, to find whom to follow.

import { routeAcceptFollower } from './follows/accept-follower'
import { routeDeleteFollowing } from './follows/delete-following'
import { createFollowsApp } from './follows/follows-app'
import { routeListPeople } from './follows/list-people'
import { routePutFollowing } from './follows/put-following'
import { routeReadPersonKey } from './follows/read-person-key'
import { routeRemoveFollower } from './follows/remove-follower'

export const followsApp = createFollowsApp()
routeListPeople(followsApp)
routeReadPersonKey(followsApp)
routePutFollowing(followsApp)
routeDeleteFollowing(followsApp)
routeAcceptFollower(followsApp)
routeRemoveFollower(followsApp)
