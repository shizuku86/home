import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ancestorsOf, moveTo, parentOf, slideOf, upFrom } from './levels'

const push = { back: 0, replace: false, through: [], there: false }

/** The history after a move. */
function after(stack: (string | undefined)[], to: string) {
  const { back, replace, through, there } = moveTo(stack, to)
  const left = stack.slice(0, stack.length - back)
  if (there) return left
  return [...(replace ? left.slice(0, -1) : left), ...through, to]
}

describe('levels', () => {
  it('go from a page in a category to it, the home, and the menu', () => {
    expect(ancestorsOf('/life/foods')).toEqual(['/life/meals', '/life', '/'])
    expect(ancestorsOf('/library/abc')).toEqual(['/library', '/'])
    expect(ancestorsOf('/library')).toEqual(['/'])
    expect(parentOf('/')).toBeUndefined()
  })

  it('are those ← names on each page', () => {
    const routes = join(import.meta.dirname, '../../routes')
    for (const file of readdirSync(routes)) {
      const code = readFileSync(join(routes, file), 'utf8')
      const back = /<NewFrame\s[^>]*?back="([^"]+)"/.exec(code)?.[1]
      const path = /createFileRoute\('([^']+)'\)/.exec(code)?.[1]
      if (!back || !path) continue
      expect(parentOf(path.replaceAll('_/', '/')), file).toBe(back)
    }
  })

  it('make the history: the home, a category, a page in it', () => {
    expect(moveTo(['/'], '/life')).toEqual(push)
    expect(moveTo(['/', '/life'], '/life/meals')).toEqual(push)
    // Another category takes the place of the one shown, however deep.
    expect(after(['/', '/life'], '/library')).toEqual(['/', '/library'])
    expect(after(['/', '/life', '/life/meals'], '/library')).toEqual([
      '/',
      '/library',
    ])
    // A page already above is gone back to.
    expect(after(['/', '/life', '/life/meals'], '/life')).toEqual([
      '/',
      '/life',
    ])
    expect(after(['/', '/life', '/life/meals'], '/')).toEqual(['/'])
    // A page beside takes the place; the pages between are put in.
    expect(after(['/', '/life', '/life/meals'], '/life/weight')).toEqual([
      '/',
      '/life',
      '/life/weight',
    ])
    expect(after(['/', '/life'], '/life/foods')).toEqual([
      '/',
      '/life',
      '/life/meals',
      '/life/foods',
    ])
    expect(after(['/', '/life'], '/settings/life')).toEqual([
      '/',
      '/settings',
      '/settings/life',
    ])
    // From the home, straight back to it.
    expect(after(['/'], '/profile/monologue/a')).toEqual([
      '/',
      '/profile/monologue/a',
    ])
  })

  it('leave what is before the new UI alone', () => {
    expect(after([undefined, '/life', '/life/meals'], '/library')).toEqual([
      undefined,
      '/library',
    ])
    expect(after(['/life/meals'], '/')).toEqual(['/'])
    expect(after([undefined, '/'], '/life')).toEqual([undefined, '/', '/life'])
  })

  it('go up to the page before when it is above, or to the parent', () => {
    expect(upFrom('/', '/profile/monologue/a')).toBe('/')
    expect(upFrom('/library', '/life/meals')).toBe('/life')
    expect(upFrom(undefined, '/life')).toBe('/')
    expect(upFrom('/life', '/')).toBeUndefined()
  })

  it('slide by how deep the pages are', () => {
    expect(slideOf('/', '/life')).toBe('down')
    expect(slideOf('/life/meals', '/library')).toBe('up')
    expect(slideOf('/life', '/library')).toBeUndefined()
  })
})
