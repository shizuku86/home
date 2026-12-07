const userAgent = 'shizuku86-home-library (+https://home.shizuku86.com)'

export async function fetchCatalog(url: string) {
  const response = await fetch(url, {
    headers: { 'User-Agent': userAgent },
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok)
    throw new Error(`Metadata provider returned ${response.status}`)
  return response
}
