import { expect, it } from 'vitest'

import { loginFrom, pageAfterLogin } from './next-page'

it('comes back to what ChatGPT asked, whole', () => {
  const asked = '?client_id=https%3A%2F%2Fchatgpt.com&state=a%26b%3D'
  const login = loginFrom({ pathname: '/connect/chatgpt', search: asked })
  expect(login.startsWith('/login?')).toBe(true)
  expect(pageAfterLogin(login.slice('/login'.length))).toBe(
    `/connect/chatgpt${asked}`,
  )
})

it('goes nowhere else', () => {
  for (const next of [
    'https://evil.example/connect/chatgpt?',
    '//evil.example/connect/chatgpt?',
    '/settings',
    '/connect/chatgpt.evil?',
    '',
  ])
    expect(pageAfterLogin(`?next=${encodeURIComponent(next)}`)).toBeUndefined()
  expect(pageAfterLogin('')).toBeUndefined()
  expect(loginFrom({ pathname: '/life', search: '?a=1' })).toBe('/login')
})
