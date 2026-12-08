import type { Page, Route } from '@playwright/test'

import app from '../../apps/api/src/index'
import { memoryBucket } from '../../apps/api/src/testing/memory-bucket'
import { sqliteD1 } from '../../apps/api/src/testing/sqlite-d1'
import type { CatalogRecord } from '../../apps/shared/book-catalog'
import { CookieJar } from './cookie-jar'

/** The web app's origin in the E2E runs (vite preview). */
export const webOrigin = 'http://localhost:3000'

/**
 * The real API (apps/api) for one test, run in the test process against an
 * in-memory SQLite database and R2 bucket. The page's requests to it are
 * answered here, with the cookies of `browser`, as the browser would keep
 * them; a test may also call it as any signed-in user, with their jar.
 */
export class Backend {
  readonly sqlite = sqliteD1()
  readonly media = memoryBucket()
  readonly env = {
    DB: this.sqlite.d1,
    MEDIA: this.media,
    ENVIRONMENT: 'development',
    WEB_ORIGIN: webOrigin,
    BETTER_AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e',
    AUTH_ALLOWED_EMAIL: 'owner@example.invalid',
    AUTH_SIGN_UP_ENABLED: 'true',
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
  }
  /** The cookies of the page's browser. */
  browser = new CookieJar()
  /**
   * What the catalogs say about an ISBN (`/books/catalog`), set by the
   * test: the real lookup would ask openBD, NDL and Google Books. A function
   * answers when it resolves; an ISBN not here is not found.
   */
  readonly catalog = new Map<
    string,
    CatalogRecord | (() => Promise<CatalogRecord>)
  >()
  /** The ISBNs the catalog was asked about, in order. */
  readonly catalogAsked: string[] = []

  /** Answers every request of the page to the API. */
  async attach(page: Page) {
    await page.route(/\/api\/(v1|auth)\//, (route) => this.answer(route))
  }

  /** One request to the API, with the cookies of `jar`. */
  async fetch(path: string, init: RequestInit = {}, jar = this.browser) {
    const headers = new Headers(init.headers)
    headers.set('Origin', webOrigin)
    const cookie = jar.header()
    if (cookie) headers.set('Cookie', cookie)
    const response = await app.fetch(
      new Request(`http://localhost:8787${path}`, { ...init, headers }),
      this.env,
      {
        waitUntil: () => undefined,
        passThroughOnException: () => undefined,
        props: {},
      },
    )
    jar.take(response)
    return response
  }

  private async answer(route: Route) {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname === '/api/v1/books/catalog')
      return this.answerCatalog(route, url.searchParams.get('isbn') ?? '')
    const headers = { ...request.headers() }
    delete headers.cookie
    const body = request.postDataBuffer()
    const response = await this.fetch(url.pathname + url.search, {
      method: request.method(),
      headers,
      body:
        body && request.method() !== 'GET' ? new Uint8Array(body) : undefined,
    })
    const out: Record<string, string> = {}
    response.headers.forEach((value, key) => {
      if (key !== 'set-cookie') out[key] = value
    })
    await route.fulfill({
      status: response.status,
      headers: out,
      body: Buffer.from(await response.arrayBuffer()),
    })
  }

  private async answerCatalog(route: Route, isbn: string) {
    this.catalogAsked.push(isbn)
    const entry = this.catalog.get(isbn)
    if (!entry)
      return route.fulfill({ status: 404, json: { error: 'Not found' } })
    await route.fulfill({
      json: typeof entry === 'function' ? await entry() : entry,
    })
  }
}
