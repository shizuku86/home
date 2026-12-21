import { textIn } from '../../../../shared/text-of'
import { readSharedLanguageFrom } from '../../../../shared/shared-language'
import { currentLanguage } from './language'

// The words of the code shared with the API and the public pages, in the
// language chosen here too.
readSharedLanguageFrom(currentLanguage)

/**
 * The text of one area (`text/<language>/web/<area>.lang`), in the
 * language chosen on this device, as a function of its key.
 */
export const textOf = <T extends { ja: Readonly<Record<string, string>> }>(
  area: T,
) => textIn(area, currentLanguage)
