import { Hono } from 'hono'
import { Server, createMcpHandler } from '@modelcontextprotocol/server'

import type { ApiBindings } from '../bindings'
import { resourceMetadataOf, scope } from './clients'
import { userOf } from './grants'
import { callTool, instructions, tools } from './tools'

// The MCP server ChatGPT connects to (docs/food-inbox.md). Every request
// carries the token of a user who allowed it; nothing is kept between two.

/** A meal in words, not photos: more than that is a mistake. */
const MAX_BODY = 256 * 1024

export const mcpApp = new Hono<{ Bindings: ApiBindings }>()

mcpApp.all('/', async (c) => {
  const userId = await userOf(
    c.env.DB,
    c.req.header('Authorization'),
    Date.now(),
  )
  if (!userId) {
    // Tells ChatGPT where to have the user allow it.
    c.header(
      'WWW-Authenticate',
      `Bearer resource_metadata="${resourceMetadataOf(c.env)}", scope="${scope}"`,
    )
    return c.json({ error: 'Unauthorized' }, 401)
  }
  const handler = createMcpHandler(
    () => {
      const server = new Server(
        { name: 'shizuku86 home', version: '1.0.0' },
        { capabilities: { tools: {} }, instructions },
      )
      server.setRequestHandler('tools/list', () => ({ tools }))
      server.setRequestHandler('tools/call', async ({ params }) => {
        const { success } = await c.env.AUTH_RATE_LIMITER.limit({
          key: `inbox:${userId}`,
        })
        if (!success)
          return {
            content: [
              { type: 'text', text: 'Not recorded: too many. Wait a minute.' },
            ],
            isError: true,
          }
        const result = await callTool(
          c.env.DB,
          userId,
          params.name,
          params.arguments ?? {},
        )
        return (
          result ?? {
            content: [{ type: 'text', text: 'There is no such tool.' }],
            isError: true,
          }
        )
      })
      return server
    },
    {
      responseMode: 'json',
      maxRequestBodySize: MAX_BODY,
      // The library's own words could hold what was sent.
      logger: { debug() {}, info() {}, warn() {}, error() {} } as never,
      onerror: (error) =>
        console.error(
          JSON.stringify({ event: 'mcp_failed', error: error.name }),
        ),
    },
  )
  const response = await handler.fetch(c.req.raw)
  return new Response(response.body, response)
})
