import { ApiError } from '../api/api-error'
import type { ApiFailure } from '../api/api-request'

export class PersonaError extends ApiError {
  constructor(
    message: string,
    status?: number,
    /** Why a public copy was refused: its books were out of date, or the
     * account is no longer public. */
    readonly reason?: 'stale' | 'not-public',
  ) {
    super(message, status)
  }
}

/** How a refused change to a persona is said. */
export const personaFailure: ApiFailure = {
  messages: {
    409: 'このIDはほかで使われています。別のIDにしてください。',
    403: 'アカウントはこれ以上増やせません（5つまで）。',
    400: '名前またはIDが正しくありません。',
  },
  fallback: '保存できませんでした。時間をおいてもう一度お試しください。',
  error: (message, status) => new PersonaError(message, status),
}
