import { useCallback, useEffect, useState } from 'react'
import { errorText } from '#/lib/error-text'
import type { ListPage } from '#/lib/sealed-records/list-page'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
/** How many records a page of the list shows (as the APIs take it). */
export const recordPageSize = 50
/** The furthest the APIs page into a list. */
export const lastRecordOffset = 1_000_000

/**
 * Reads one page of records (narrowed as the page shows them). `signal` is
 * aborted once the page is no longer wanted (another account, another
 * kind): a reader that keeps more than it returns keeps nothing then.
 */
export type RecordPageReader<TRecord> = (
  page: ListPage,
  signal: AbortSignal,
) => Promise<TRecord[]>

/**
 * A page of records and what is being done to them (the items, the meals
 * and the sleep pages): the page read, a change in progress, and what the
 * last one said. Read again when the owner or the reader change (a reader
 * that narrows the list is a new one when the narrowing changes).
 */
export function useRecordList<TRecord>({
  owner,
  read,
}: {
  /** Who the records are of; nothing is read without one. */
  owner: string | undefined
  /** Kept the same across renders (a module function or a useCallback). */
  read: RecordPageReader<TRecord>
}) {
  const [records, setRecords] = useState<TRecord[]>([])
  const [offset, setOffset] = useState(0)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    setRecords([])
    if (!owner) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    read({ limit: recordPageSize, offset }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setRecords(data)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(errorText(cause, say('use-record-list.error-text')))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [owner, read, offset, revision])

  /** Reads the page shown again. */
  const reload = useCallback(() => setRevision((value) => value + 1), [])
  /** Reads the first page again, where a new or changed record shows. */
  const showFirst = useCallback(() => {
    setOffset(0)
    setRevision((value) => value + 1)
  }, [])
  /** Clears what the last change said, as a new piece of work starts. */
  const clearMessages = useCallback(() => {
    setError('')
    setNotice('')
  }, [])

  /**
   * Makes one change, the page busy meanwhile; says `done` when it worked,
   * else the error (or `failed`). True when it worked.
   */
  const run = useCallback(
    async (
      action: () => Promise<unknown>,
      { done, failed }: { done: string; failed: string },
    ) => {
      setBusy(true)
      setError('')
      setNotice('')
      try {
        await action()
        setNotice(done)
        return true
      } catch (cause) {
        setError(errorText(cause, failed))
        return false
      } finally {
        setBusy(false)
      }
    },
    [],
  )

  return {
    records,
    offset,
    /** Raised whenever the list is read again (for views that follow it). */
    revision,
    loading,
    busy,
    error,
    notice,
    setOffset,
    setError,
    reload,
    showFirst,
    clearMessages,
    run,
  }
}

export type RecordList<TRecord> = ReturnType<typeof useRecordList<TRecord>>
