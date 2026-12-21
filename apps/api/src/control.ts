// The devices' hold (制御, docs/device-control.md): 制御する holds the
// phone, the tablet and the PC together, 解除する frees them. Each device
// reads it and holds itself (the PC's app covers the screens).

import { createControlApp } from './control/control-app'
import { routePutControl } from './control/put-control'
import { routePutDevice } from './control/put-device'
import { routePutSleep } from './control/put-sleep'
import { routeReadControl } from './control/read-control'

export const controlApp = createControlApp()
routeReadControl(controlApp)
routePutControl(controlApp)
routePutDevice(controlApp)
routePutSleep(controlApp)
