import { useCallback, useRef, useState } from 'react'
import { errorText } from '#/lib/error-text'

import {
  parseMagazineCode,
  printedMagazineCode,
} from '../../../../shared/magazine-code'
import { sameIssue } from '#/lib/books/magazine'
import type { ListedBook } from '#/lib/library-cache'
import { useLibraryCache } from '#/lib/library-cache-provider'
import {
  blankIssue,
  earlierIssue,
  numbersOf,
  withLabel,
  withListPrice,
} from '#/lib/magazine-draft'
import type { IssueDraft } from '#/lib/magazine-draft'
import { messageOf, saveIssue } from './save-issue'

import { textOf } from '#/lib/text/text'
import magazinesText from '#/text/magazines.gen'

const say = textOf(magazinesText)
/**
 * Registering an issue: a barcode read (typed, scanned or from the
 * camera) opens a draft filled from it and from the earlier issues of the
 * same magazine; the draft is then saved.
 */
export function useIssueRegistration(magazines: ListedBook[]) {
  const cache = useLibraryCache()
  const scanRef = useRef<HTMLInputElement>(null)
  const [scanValue, setScanValue] = useState('')
  const [draft, setDraft] = useState<IssueDraft>()
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [showScanner, setShowScanner] = useState(false)

  const update = (change: Partial<IssueDraft>) =>
    setDraft((current) => current && withLabel({ ...current, ...change }))

  const openIssue = useCallback(
    (value: string, addOn: string | null = null) => {
      setError(undefined)
      setNotice(undefined)
      const read = parseMagazineCode(value, addOn)
      if (!read) {
        setError(
          /^(97[89]|19[12])/.test(value)
            ? say('use-issue-registration.set-error')
            : say('use-issue-registration.set-error-2'),
        )
        return
      }
      if (magazines.some((m) => m.magazine && sameIssue(m.magazine, read))) {
        setError(
          say('use-issue-registration.set-error-3', {
            printedMagazineCode: printedMagazineCode(read),
          }),
        )
        return
      }
      const earlier = earlierIssue(magazines, read.code)
      const next: IssueDraft = {
        ...blankIssue(),
        jan: read.jan,
        code: read.code,
        year: String(read.year),
        issue: String(read.issue),
        week: read.week,
        extra: read.extra,
        name: earlier?.seriesName ?? '',
        publisher: earlier?.publisher ?? '',
        locationName: earlier?.locationName ?? '',
        fromEarlier: !!earlier?.seriesName,
      }
      setDraft(withLabel(withListPrice(next, read.priceExTax)))
    },
    [magazines],
  )

  function submitScan(value: string) {
    const code = value.replace(/\D/g, '')
    setScanValue('')
    if (!code) return
    // The add-on alone, as some readers send it after the main code.
    if (code.length === 5 && draft) {
      if (/^0\d{4}$/.test(code) && code !== '00000') {
        setDraft((current) => current && withListPrice(current, Number(code)))
        setNotice(say('use-issue-registration.set-notice'))
      }
      return
    }
    openIssue(code)
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!draft) return
    const numbers = numbersOf(draft)
    if (!numbers || !/^\d{5}$/.test(draft.code)) {
      setError(say('use-issue-registration.set-error-4'))
      return
    }
    setSaving(true)
    setError(undefined)
    setNotice(undefined)
    try {
      await saveIssue(draft, numbers)
      setDraft(undefined)
      setNotice(
        say('use-issue-registration.set-notice-2', {
          trim: draft.name.trim(),
          trim2: draft.label.trim(),
        }),
      )
      requestAnimationFrame(() => scanRef.current?.focus())
      await cache.refresh()
    } catch (cause) {
      setError(errorText(cause, messageOf(0)))
    } finally {
      setSaving(false)
    }
  }

  return {
    scanRef,
    scanValue,
    setScanValue,
    draft,
    setDraft,
    update,
    error,
    notice,
    saving,
    showScanner,
    setShowScanner,
    openIssue,
    submitScan,
    save,
    /** Starts a draft without a barcode. */
    openBlank: () => {
      setError(undefined)
      setNotice(undefined)
      setDraft(withLabel(blankIssue()))
    },
  }
}
