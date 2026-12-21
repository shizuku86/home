import { useEffect, useState } from 'react'

import { loadCrypto } from '../crypto'
import { photoCipher } from './photo-cipher'
import type { PhotoCipher } from './photo-types'

/** The photos' cipher, once the crypto library has loaded. */
export function usePhotoCipher() {
  const [cipher, setCipher] = useState<PhotoCipher>()
  useEffect(() => {
    let current = true
    void loadCrypto().then(({ sodium }) => {
      if (current) setCipher(photoCipher(sodium))
    })
    return () => {
      current = false
    }
  }, [])
  return cipher
}
