import { textIn } from '../../../../shared/text-of'
import { currentLanguage } from './language'

/**
 * The text of one area (`text/<language>/web/<area>.lang`), in the
 * language chosen on this device, as a function of its key.
 */
export const textOf = <T extends { ja: Readonly<Record<string, string>> }>(
  area: T,
) => textIn(area, currentLanguage)
