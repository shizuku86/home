/** A key's fingerprint as people compare it: `1a2b 3c4d …`. */
export function fingerprintText(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .match(/.{4}/g)!
    .join(' ')
}
