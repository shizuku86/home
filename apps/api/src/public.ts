// Public accounts (docs/accounts-design.md 4, A3): a persona made public
// has a plain-text copy of its shelf, written by the owner's browser and
// read by anyone, signed in or not (portfolio.shizuku86.com/@handle).
// Only its profile and the books it shows are public: never sleep.

import { createPublicApp } from './public/public-app'
import { routePutShelf } from './public/put-shelf'
import { routeReadIcon } from './public/read-icon'
import { routeReadProfile } from './public/read-profile'

export const publicApp = createPublicApp()
routePutShelf(publicApp)
routeReadProfile(publicApp)
routeReadIcon(publicApp)
