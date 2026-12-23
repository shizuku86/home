/**
 * The units each kind of measure converts between: how many of the kind's
 * base unit one is, and (temperatures) where its zero stands on it.
 */
export const measures = {
  length: {
    mm: { size: 0.001 },
    cm: { size: 0.01 },
    m: { size: 1 },
    km: { size: 1000 },
    inch: { size: 0.0254 },
    foot: { size: 0.3048 },
    yard: { size: 0.9144 },
    mile: { size: 1609.344 },
    sun: { size: 1 / 33 },
    shaku: { size: 10 / 33 },
  },
  weight: {
    mg: { size: 0.001 },
    g: { size: 1 },
    kg: { size: 1000 },
    t: { size: 1_000_000 },
    ounce: { size: 28.349523125 },
    pound: { size: 453.59237 },
    kan: { size: 3750 },
  },
  area: {
    cm2: { size: 0.0001 },
    m2: { size: 1 },
    are: { size: 100 },
    ha: { size: 10_000 },
    km2: { size: 1_000_000 },
    jo: { size: 1.62 },
    tsubo: { size: 400 / 121 },
    acre: { size: 4046.8564224 },
  },
  volume: {
    ml: { size: 1 },
    l: { size: 1000 },
    m3: { size: 1_000_000 },
    teaspoon: { size: 5 },
    tablespoon: { size: 15 },
    cup: { size: 200 },
    go: { size: 2_401_000 / 13_310 },
    sho: { size: 2_401_000 / 1331 },
    gallon: { size: 3785.411784 },
  },
  temperature: {
    celsius: { size: 1, zero: 273.15 },
    fahrenheit: { size: 5 / 9, zero: (459.67 * 5) / 9 },
    kelvin: { size: 1, zero: 0 },
  },
  speed: {
    mps: { size: 1 },
    kmh: { size: 1 / 3.6 },
    mph: { size: 0.44704 },
    knot: { size: 1852 / 3600 },
  },
  data: {
    byte: { size: 1 },
    kb: { size: 1e3 },
    mb: { size: 1e6 },
    gb: { size: 1e9 },
    tb: { size: 1e12 },
    kib: { size: 2 ** 10 },
    mib: { size: 2 ** 20 },
    gib: { size: 2 ** 30 },
    tib: { size: 2 ** 40 },
  },
} as const

export type Measure = keyof typeof measures
export type Unit = {
  [TMeasure in Measure]: keyof (typeof measures)[TMeasure]
}[Measure]

export const measureNames = Object.keys(measures) as Measure[]
export const unitsOf = (measure: Measure) =>
  Object.keys(measures[measure]) as Unit[]

const unitOf = (measure: Measure, unit: Unit) =>
  (measures[measure] as Partial<Record<Unit, { size: number; zero?: number }>>)[
    unit
  ] ?? { size: NaN }

export function convert(measure: Measure, value: number, from: Unit, to: Unit) {
  if (from === to) return value
  const a = unitOf(measure, from)
  const b = unitOf(measure, to)
  const converted = (value * a.size + (a.zero ?? 0) - (b.zero ?? 0)) / b.size
  // Taking one zero from another leaves a trace such as 1e-14.
  return a.zero === undefined ? converted : Math.round(converted * 1e9) / 1e9
}

/** A number as typed: full-width digits, and commas between thousands, too. Undefined if it is none. */
export function numberOf(text: string) {
  const plain = text.normalize('NFKC').replace(/[−‐–]/g, '-').trim()
  if (!/^[-+]?((\d+|\d{1,3}(,\d{3})+)(\.\d*)?|\.\d+)$/.test(plain))
    return undefined
  const value = Number(plain.replaceAll(',', ''))
  return Number.isFinite(value) ? value : undefined
}

/** Ten digits at most, with commas; too large or small, as 1.5e+20. */
export function formatNumber(value: number, language: string) {
  const size = Math.abs(value)
  if (size !== 0 && (size >= 1e15 || size < 1e-6))
    return String(Number(value.toPrecision(10)).toExponential())
  return new Intl.NumberFormat(language, {
    maximumSignificantDigits: 10,
  }).format(value === 0 ? 0 : value)
}
