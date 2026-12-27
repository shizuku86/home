// What a request to the API carries, as fetch options. Kept apart from
// `apiFetch` (which needs the page's settings) so tests can use it too.

/** How a request to the API is sent. */
export interface ApiInit {
  method?: string
  /**
   * The signed-in user the request is for (`X-Expected-User`): the API
   * refuses it if the session switched meanwhile (another tab signing in).
   */
  user?: string
  /** An added account to act as (`X-Persona`); the main one without it. */
  persona?: string
  /** A body sent as JSON. */
  json?: unknown
  /** A body sent as it is, with its own type (`Content-Type`). */
  body?: Blob | Uint8Array
  /** The body's type when `body` is not a Blob. */
  contentType?: string
  /** `no-store` unless the response never changes. */
  cache?: RequestCache
  /** Ends the request, and the reading of its answer, when aborted. */
  signal?: AbortSignal
}

/** The fetch options of a request to the API: the session, and `init`. */
export function apiRequestInit(init: ApiInit = {}): RequestInit {
  const headers: Record<string, string> = {}
  if (init.user) headers['X-Expected-User'] = init.user
  if (init.persona) headers['X-Persona'] = init.persona
  let body: BodyInit | undefined
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(init.json)
  } else if (init.body !== undefined) {
    const type =
      init.contentType ?? (init.body instanceof Blob ? init.body.type : '')
    if (type) headers['Content-Type'] = type
    body = init.body as BodyInit
  }
  return {
    method: init.method ?? 'GET',
    credentials: 'include',
    cache: init.cache ?? 'no-store',
    headers,
    body,
    signal: init.signal,
  }
}
