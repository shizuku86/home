import { describe, expect, it } from 'vitest'
import { languageOfCookies } from './language-cookie'

describe('the language cookie', () => {
  it('is read among the others, or found missing', () => {
    expect(languageOfCookies('a=1; shizuku86-language=en; b=2')).toBe('en')
    expect(languageOfCookies('shizuku86-language=ja')).toBe('ja')
    expect(languageOfCookies('x-shizuku86-language=en; a')).toBeUndefined()
    expect(languageOfCookies('')).toBeUndefined()
  })
})
