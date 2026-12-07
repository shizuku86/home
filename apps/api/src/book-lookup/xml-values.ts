import { normalizeBookText } from '../../../shared/book-metadata'

const xmlEntities: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  quot: '"',
}

export function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (/^#x/i.test(name))
        return String.fromCodePoint(Number.parseInt(name.slice(2), 16))
      if (name.startsWith('#'))
        return String.fromCodePoint(Number.parseInt(name.slice(1), 10))
      return xmlEntities[name.toLowerCase()] ?? entity
    })
}

export function xmlValues(xml: string, tag: string) {
  const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g')
  return [...xml.matchAll(pattern)]
    .map((match) => normalizeBookText(decodeXml(match[1])))
    .filter((value): value is string => !!value)
}
