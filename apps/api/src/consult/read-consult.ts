import { createRoute, z } from '@hono/zod-openapi'
import { json } from '../http/openapi-responses'
import type { ApiBindings } from '../bindings'
import { consultErrors } from './consult-app'
import type { ConsultApp } from './consult-app'
import { services } from './consult-types'
import type { Service } from './consult-types'
import { dailyLimits, dayInJapan, questionsLeft } from './usage'

/** The key of a service; undefined when it is not set up here. */
export const keyOf = (env: ApiBindings, service: Service) =>
  (service === 'claude' ? env.ANTHROPIC_API_KEY : env.OPENAI_API_KEY) ||
  undefined

export function routeReadConsult(consultApp: ConsultApp) {
  consultApp.openapi(
    createRoute({
      method: 'get',
      path: '/',
      responses: {
        200: json(
          z.object({
            services: z.array(z.enum(services)),
            left: z.number().int(),
            limit: z.number().int(),
          }),
          'The AI services set up, and the questions left today',
        ),
        ...consultErrors,
      },
    }),
    async (c) =>
      c.json(
        {
          services: services.filter((service) => keyOf(c.env, service)),
          left: await questionsLeft(
            c.env.DB,
            c.get('consultUserId'),
            dayInJapan(Date.now()),
          ),
          limit: dailyLimits.user,
        },
        200,
      ),
  )
}
