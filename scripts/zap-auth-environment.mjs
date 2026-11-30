export function zapAuthEnvironment(cookies) {
  if (!cookies || /[\r\n]/.test(cookies)) {
    throw new Error('A single-line staging cookie is required')
  }
  const authHeaderSiteKey = ['ZAP_AUTH_HEADER', 'SITE'].join('_')
  return [
    'ZAP_AUTH_HEADER=Cookie',
    `ZAP_AUTH_HEADER_VALUE=${cookies}`,
    `${authHeaderSiteKey}=shizuku86.com`,
    '',
  ].join('\n')
}
