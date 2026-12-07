import { useCallback, useEffect, useState } from 'react'

/** How many records a page of the list shows (as the APIs take it). */
export const recordPageSize = 50
/** The furthest the APIs page into a list. */
export const lastRecordOffset = 1_000_000

/** Reads one page of records: `path` is the query, limit and offset included. */
export type RecordPageReader<TRecord> = (
  path: string,
  signal: AbortSignal,
) => Promise<TRecord[]>

/**
 * A page of records and what is being done to them (the items, the meals
 * and the sleep pages): the page read, a change in progress, and what the
 * last one said. Read again when the owner, the query or the reader change.
 */
export function useRecordList<TRecord>({
  owner,
  query = '',
  read,
}: {
  /** Who the records are of; nothing is read without one. */
  owner: string | undefined
  /** Narrowing the list (`status=active`), without the page. */
  query?: string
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
    const page = new URLSearchParams(query)
    page.set('limit', String(recordPageSize))
    page.set('offset', String(offset))
    read(`?${page}`, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setRecords(data)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error ? cause.message : '取得に失敗しました。',
          )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [owner, query, read, offset, revision])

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
        setError(cause instanceof Error ? cause.message : failed)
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
