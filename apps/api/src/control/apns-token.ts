// The token that lets the API send to Apple's push service (APNs): a JWT
// signed with the team's APNs key (ES256), kept for 40 minutes (Apple takes
// one for an hour, and refuses a new one more often than every 20).

/** The Apple Developer team (not secret: part of every signed app). */
const TEAM_ID = '54V522KY3M'
const KEEP_MS = 40 * 60_000

let kept: { keyId: string; token: string; at: number } | undefined

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const text64 = (value: unknown) =>
  base64url(new TextEncoder().encode(JSON.stringify(value)))

/** The key's PEM (`-----BEGIN PRIVATE KEY-----` …) as PKCS #8 bytes. */
function pkcs8(pem: string) {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
}

/** A token for the key, made again after 40 minutes. */
export async function apnsToken(
  privateKey: string,
  keyId: string,
  now = Date.now(),
) {
  if (kept && kept.keyId === keyId && now - kept.at < KEEP_MS) return kept.token
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pkcs8(privateKey),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
  const head = `${text64({ alg: 'ES256', kid: keyId })}.${text64({
    iss: TEAM_ID,
    iat: Math.floor(now / 1000),
  })}`
  // WebCrypto signs ECDSA as r‖s, the form a JWT takes.
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      new TextEncoder().encode(head),
    ),
  )
  const token = `${head}.${base64url(signature)}`
  kept = { keyId, token, at: now }
  return token
}
