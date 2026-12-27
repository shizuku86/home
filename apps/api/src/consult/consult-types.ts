import { z } from '@hono/zod-openapi'

export const services = ['claude', 'openai'] as const
export type Service = (typeof services)[number]

/** Characters taken at most, so that one question's cost has a ceiling. */
export const consultLimits = {
  records: 40_000,
  question: 4_000,
  answer: 40_000,
  messages: 21,
  /** Everything said so far, the records aside. */
  conversation: 60_000,
} as const

const messageSchema = z.discriminatedUnion('role', [
  z
    .object({
      role: z.literal('user'),
      text: z.string().trim().min(1).max(consultLimits.question),
    })
    .strict(),
  z
    .object({
      role: z.literal('assistant'),
      text: z.string().trim().min(1).max(consultLimits.answer),
    })
    .strict(),
])

export const questionSchema = z
  .object({
    service: z.enum(services),
    /** The records chosen, as text; empty when none are. */
    records: z.string().max(consultLimits.records),
    /** The conversation: the user first and last, taking turns. */
    messages: z
      .array(messageSchema)
      .min(1)
      .max(consultLimits.messages)
      .refine(
        (messages) =>
          messages.length % 2 === 1 &&
          messages.every(
            ({ role }, i) => role === (i % 2 ? 'assistant' : 'user'),
          ) &&
          messages.reduce((sum, { text }) => sum + text.length, 0) <=
            consultLimits.conversation,
      ),
  })
  .strict()

export type Question = z.infer<typeof questionSchema>

/**
 * One line of the answer (NDJSON): its text as it is written, then how it
 * ended. `cut`: it reached its length limit; `refused`: the AI declined.
 */
export type AnswerEvent =
  | { type: 'text'; text: string }
  | { type: 'end'; how: 'done' | 'cut' | 'refused' | 'failed' }

/** The answer of an AI service: its text, then how it ended (returned). */
export type Answer = AsyncGenerator<string, 'done' | 'cut' | 'refused'>
