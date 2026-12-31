import { createRoute, z } from '@hono/zod-openapi'
import { body, errorResponse } from '../http/openapi-responses'
import { askClaude } from './ask-claude'
import { askOpenAi } from './ask-openai'
import { consultErrors } from './consult-app'
import type { ConsultApp } from './consult-app'
import { consultLimits, questionSchema } from './consult-types'
import type { Answer, AnswerEvent, Service } from './consult-types'
import { keyOf } from './read-consult'
import { countQuestion, dayInJapan, uncountQuestion } from './usage'

/**
 * What went wrong, for the log: the kind of error, its HTTP status and
 * the service's code for it (insufficient_quota) only. Its message may
 * quote what was asked, so it is never logged; nor is a code that is not
 * a plain name.
 */
function logFailure(service: Service, error: unknown) {
  const { status, code } = (error ?? {}) as {
    status?: unknown
    code?: unknown
  }
  console.error(
    JSON.stringify({
      event: 'consult_failed',
      service,
      error: error instanceof Error ? error.constructor.name : typeof error,
      status: typeof status === 'number' ? status : null,
      code:
        typeof code === 'string' && /^[a-z][a-z0-9_]{0,59}$/.test(code)
          ? code
          : null,
    }),
  )
}

export function routeAsk(consultApp: ConsultApp) {
  consultApp.openapi(
    createRoute({
      method: 'post',
      path: '/',
      request: body(questionSchema),
      responses: {
        200: {
          content: { 'application/x-ndjson': { schema: z.string() } },
          description: 'The answer as it is written, one event a line',
        },
        ...consultErrors,
        429: errorResponse('No questions left today'),
        502: errorResponse('The AI service did not answer'),
        503: errorResponse('The AI service is not set up'),
      },
    }),
    async (c) => {
      const question = c.req.valid('json')
      const { service } = question
      const key = keyOf(c.env, service)
      if (!key) return c.json({ error: 'Not configured' }, 503)
      const userId = c.get('consultUserId')
      const day = dayInJapan(Date.now())
      if (!(await countQuestion(c.env.DB, userId, day)))
        return c.json({ error: 'Too many requests' }, 429)

      const abort = new AbortController()
      const answer: Answer = (service === 'claude' ? askClaude : askOpenAi)(
        key,
        question,
        abort.signal,
      )
      // Waits for the first words, so a service that is down is told by
      // the status, and the question is not counted.
      let next: Awaited<ReturnType<Answer['next']>>
      try {
        next = await answer.next()
      } catch (error) {
        logFailure(service, error)
        await uncountQuestion(c.env.DB, userId, day)
        return c.json({ error: 'The AI service did not answer' }, 502)
      }

      const encoder = new TextEncoder()
      const line = (event: AnswerEvent) =>
        encoder.encode(`${JSON.stringify(event)}\n`)
      let written = 0
      const stream = new ReadableStream<Uint8Array>({
        async pull(controller) {
          if (next.done) {
            controller.enqueue(line({ type: 'end', how: next.value }))
            controller.close()
            return
          }
          // No longer than the conversation takes back with the next question.
          const text = next.value.slice(0, consultLimits.answer - written)
          written += text.length
          if (text) controller.enqueue(line({ type: 'text', text }))
          if (text.length < next.value.length) {
            abort.abort()
            controller.enqueue(line({ type: 'end', how: 'cut' }))
            controller.close()
            return
          }
          try {
            next = await answer.next()
          } catch (error) {
            if (abort.signal.aborted) return
            logFailure(service, error)
            controller.enqueue(line({ type: 'end', how: 'failed' }))
            controller.close()
          }
        },
        // The page was closed, or 止める pressed: the AI stops writing.
        cancel: () => abort.abort(),
      })
      return new Response(stream, {
        headers: {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }) as never
    },
  )
}
