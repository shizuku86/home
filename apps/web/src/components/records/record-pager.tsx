import { Button } from '#/components/ui/button'
import { lastRecordOffset, recordPageSize } from '#/lib/use-record-list'
import type { RecordList } from '#/lib/use-record-list'

import { textOf } from '#/lib/text/text'
import recordsText from '#/text/records.gen'

const say = textOf(recordsText)
/** 前へ・次へ, for a list read a page at a time. */
export function RecordPager<TRecord>({ list }: { list: RecordList<TRecord> }) {
  const { offset, loading, busy, error, records, setOffset } = list
  return (
    <div className="mt-5 flex items-center gap-3">
      <Button
        variant="outline"
        disabled={busy || loading || offset === 0}
        onClick={() =>
          setOffset((value) => Math.max(0, value - recordPageSize))
        }
      >
        {say('record-pager.button')}
      </Button>
      <span className="text-sm">
        {offset / recordPageSize + 1}
        {say('record-pager.span')}
      </span>
      <Button
        variant="outline"
        disabled={
          busy ||
          loading ||
          !!error ||
          records.length < recordPageSize ||
          offset + recordPageSize > lastRecordOffset
        }
        onClick={() => setOffset((value) => value + recordPageSize)}
      >
        {say('record-pager.button-2')}
      </Button>
    </div>
  )
}
