// The nutrients a いつもの food or drink may say it has (docs/meals-api.md),
// for as much of it as is usually eaten. Each may be left out: not known,
// which is not 0. A meal's copy has them as eaten, so that a day's can be
// added up from its meals.

/** The nutrients always asked for: the label's five first. */
const basicUnits = {
  energy: 'kcal',
  protein: 'g',
  fat: 'g',
  carbohydrate: 'g',
  salt: 'g',
  /** 糖質: the carbohydrate that is not fiber (糖類 is `totalSugars`). */
  sugar: 'g',
  fiber: 'g',
  potassium: 'mg',
  calcium: 'mg',
  iron: 'mg',
  vitaminC: 'mg',
  caffeine: 'mg',
} as const

/** The others, chosen from their groups when a food says it has them. */
const groupedUnits = {
  basics: {
    water: 'g',
  },
  carbohydrates: {
    totalSugars: 'g',
    addedSugars: 'g',
    freeSugars: 'g',
    glucose: 'g',
    fructose: 'g',
    galactose: 'g',
    sucrose: 'g',
    maltose: 'g',
    lactose: 'g',
    starch: 'g',
    resistantStarch: 'g',
    oligosaccharide: 'g',
    solubleFiber: 'g',
    insolubleFiber: 'g',
  },
  fats: {
    saturatedFat: 'g',
    monounsaturatedFat: 'g',
    polyunsaturatedFat: 'g',
    transFat: 'g',
    shortChainFat: 'g',
    mediumChainFat: 'g',
    longChainFat: 'g',
    omega3: 'g',
    omega6: 'g',
    omega9: 'g',
    alphaLinolenicAcid: 'mg',
    gammaLinolenicAcid: 'mg',
    linoleicAcid: 'mg',
    oleicAcid: 'mg',
    palmiticAcid: 'mg',
    stearicAcid: 'mg',
    arachidonicAcid: 'mg',
    epa: 'mg',
    dha: 'mg',
    dpa: 'mg',
    cholesterol: 'mg',
    phospholipid: 'mg',
  },
  essentialAminoAcids: {
    valine: 'mg',
    leucine: 'mg',
    isoleucine: 'mg',
    lysine: 'mg',
    methionine: 'mg',
    phenylalanine: 'mg',
    threonine: 'mg',
    tryptophan: 'mg',
    histidine: 'mg',
  },
  otherAminoAcids: {
    arginine: 'mg',
    alanine: 'mg',
    asparticAcid: 'mg',
    asparagine: 'mg',
    glutamicAcid: 'mg',
    glutamine: 'mg',
    glycine: 'mg',
    proline: 'mg',
    serine: 'mg',
    tyrosine: 'mg',
    cysteine: 'mg',
  },
  fatSolubleVitamins: {
    vitaminA: 'μg',
    vitaminD: 'μg',
    vitaminE: 'mg',
    vitaminK: 'μg',
  },
  waterSolubleVitamins: {
    vitaminB1: 'mg',
    vitaminB2: 'mg',
    vitaminB3: 'mg',
    vitaminB5: 'mg',
    vitaminB6: 'mg',
    vitaminB7: 'μg',
    vitaminB9: 'μg',
    vitaminB12: 'μg',
  },
  vitaminForms: {
    retinol: 'μg',
    alphaCarotene: 'μg',
    betaCarotene: 'μg',
    betaCryptoxanthin: 'μg',
    vitaminD2: 'μg',
    vitaminD3: 'μg',
    alphaTocopherol: 'mg',
    betaTocopherol: 'mg',
    gammaTocopherol: 'mg',
    deltaTocopherol: 'mg',
    vitaminK1: 'μg',
    vitaminK2: 'μg',
  },
  majorMinerals: {
    sodium: 'mg',
    magnesium: 'mg',
    phosphorus: 'mg',
    chlorine: 'mg',
    sulfur: 'mg',
  },
  traceMinerals: {
    hemeIron: 'mg',
    nonHemeIron: 'mg',
    zinc: 'mg',
    copper: 'mg',
    manganese: 'mg',
    iodine: 'μg',
    selenium: 'μg',
    chromium: 'μg',
    molybdenum: 'μg',
    fluorine: 'mg',
  },
  relatedSubstances: {
    choline: 'mg',
    inositol: 'mg',
    taurine: 'mg',
    creatine: 'mg',
    carnitine: 'mg',
    coenzymeQ10: 'mg',
    alphaLipoicAcid: 'mg',
    glutathione: 'mg',
    carnosine: 'mg',
    anserine: 'mg',
    ornithine: 'mg',
    citrulline: 'mg',
    gaba: 'mg',
    collagen: 'mg',
    betaine: 'mg',
  },
  functionalSubstances: {
    polyphenol: 'mg',
    flavonoid: 'mg',
    catechin: 'mg',
    anthocyanin: 'mg',
    isoflavone: 'mg',
    quercetin: 'mg',
    rutin: 'mg',
    hesperidin: 'mg',
    resveratrol: 'mg',
    chlorogenicAcid: 'mg',
    sesamin: 'mg',
    curcumin: 'mg',
    lycopene: 'mg',
    lutein: 'mg',
    zeaxanthin: 'mg',
    astaxanthin: 'mg',
    capsaicin: 'mg',
    allicin: 'mg',
    sulforaphane: 'mg',
    saponin: 'mg',
    betaGlucan: 'mg',
    plantSterol: 'mg',
  },
  organicAcids: {
    citricAcid: 'mg',
    malicAcid: 'mg',
    aceticAcid: 'mg',
    lacticAcid: 'mg',
    succinicAcid: 'mg',
    tartaricAcid: 'mg',
  },
  otherSubstances: {
    theobromine: 'mg',
    alcohol: 'g',
    purine: 'mg',
    oxalicAcid: 'mg',
    phyticAcid: 'mg',
    nitrate: 'mg',
    nitrite: 'mg',
    tannin: 'mg',
  },
  sugarAlcohols: {
    xylitol: 'g',
    erythritol: 'g',
    sorbitol: 'g',
    maltitol: 'g',
    mannitol: 'g',
    lactitol: 'g',
  },
  sweeteners: {
    aspartame: 'mg',
    sucralose: 'mg',
    acesulfameK: 'mg',
    saccharin: 'mg',
    steviolGlycoside: 'mg',
  },
} as const

/** Every nutrient and its unit, in the order shown. A name is kept in the
 * records: it is never renamed, nor its unit changed. */
export const nutrientUnits = {
  ...basicUnits,
  ...groupedUnits.basics,
  ...groupedUnits.carbohydrates,
  ...groupedUnits.fats,
  ...groupedUnits.essentialAminoAcids,
  ...groupedUnits.otherAminoAcids,
  ...groupedUnits.fatSolubleVitamins,
  ...groupedUnits.waterSolubleVitamins,
  ...groupedUnits.vitaminForms,
  ...groupedUnits.majorMinerals,
  ...groupedUnits.traceMinerals,
  ...groupedUnits.relatedSubstances,
  ...groupedUnits.functionalSubstances,
  ...groupedUnits.organicAcids,
  ...groupedUnits.otherSubstances,
  ...groupedUnits.sugarAlcohols,
  ...groupedUnits.sweeteners,
}

export type Nutrient = keyof typeof nutrientUnits
export type Nutrients = Partial<Record<Nutrient, number>>

export type NutrientGroup = keyof typeof groupedUnits

export const nutrientKeys = Object.keys(nutrientUnits) as Nutrient[]
export const basicNutrients = Object.keys(basicUnits) as Nutrient[]
export const nutrientGroups = Object.keys(groupedUnits) as NutrientGroup[]

/** The nutrients of a group, but for those always asked for. */
export const nutrientsIn = (group: NutrientGroup) =>
  Object.keys(groupedUnits[group]) as Nutrient[]

/**
 * A name as it is searched: タンパク質 also by たんぱく, α-リノレン酸 also
 * without its hyphen.
 */
export const searchedAs = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-\u2010]/g, '')
    .replace(/[\u3041-\u3096]/g, (kana) =>
      String.fromCharCode(kana.charCodeAt(0) + 0x60),
    )

export const nutrientLimit = 100_000

/** An amount of a nutrient: 0 or more, at most 3 places after the point. */
export const isNutrientAmount = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= nutrientLimit &&
  Math.abs(Math.round(value * 1000) - value * 1000) < 1e-6

/**
 * The nutrients given, checked: unknown names are dropped, and those not
 * known (null) are left out. Undefined when any is not keepable.
 */
export function nutrientsOf(input: unknown): Nutrients | undefined {
  if (input === undefined || input === null) return {}
  if (typeof input !== 'object' || Array.isArray(input)) return undefined
  const given = input as Record<string, unknown>
  const out: Nutrients = {}
  for (const key of nutrientKeys) {
    const value = given[key] ?? null
    if (value === null) continue
    if (!isNutrientAmount(value)) return undefined
    out[key] = value
  }
  return out
}

/** The same nutrients in `ratio` times as much. */
export function scaledNutrients(nutrients: Nutrients, ratio: number) {
  const out: Nutrients = {}
  for (const key of nutrientKeys) {
    const value = nutrients[key]
    if (value !== undefined) out[key] = Math.round(value * ratio * 1000) / 1000
  }
  return out
}
