const CANONICAL_ORIGIN = 'https://shizuku86.com'

export default {
  fetch(request: Request): Response {
    const source = new URL(request.url)
    const destination = new URL(
      source.pathname + source.search,
      CANONICAL_ORIGIN,
    )

    return Response.redirect(destination.href, 308)
  },
}
