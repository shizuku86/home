import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'

import { dayLabel } from '#/components/sleep-analysis/day-label'
import type { Span } from '#/lib/span/span-types'
import { dayOfSpan, minutesOf } from '#/lib/span/spans'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import type { Spans } from './use-spans'
import { SpanDialog } from './span-dialog'
import { lengthText, whenText } from './span-words'

const icon =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-n-muted hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50'

/** Spans, each corrected in a window, or deleted after asking. */
export function SpanList({
  label,
  spans,
  shown,
  withDay = false,
}: {
  label: string
  spans: Spans
  shown: Span[]
  /** Said of each, where they are of many days. */
  withDay?: boolean
}) {
  const [editing, setEditing] = useState<Span>()
  const [deleting, setDeleting] = useState<Span>()
  const { say, busy, now, records } = spans
  const nameOf = (span: Span) =>
    [
      withDay && records && dayLabel(dayOfSpan(span, records.dayStartHour)),
      whenText(say, span, now),
    ]
      .filter(Boolean)
      .join(' ')
  return (
    <>
      <ul aria-label={label}>
        {shown.map((span) => {
          const when = nameOf(span)
          const minutes = minutesOf(span)
          return (
            <li
              key={span.id}
              className="flex items-center gap-2 border-b border-n-line py-1.5 text-n-sm last:border-b-0"
            >
              <span className="min-w-0 flex-1 text-n-muted tabular-nums">
                {when}
              </span>
              <span className="shrink-0 font-bold tabular-nums">
                {minutes !== undefined && lengthText(say, minutes)}
              </span>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={say('edit-of', { when })}
                title={say('edit')}
                disabled={busy}
                className={icon}
                onClick={() => setEditing(span)}
              >
                <Pencil aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={say('delete-of', { when })}
                title={say('delete')}
                disabled={busy}
                className={`${icon} hover:text-n-danger`}
                onClick={() => setDeleting(span)}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </li>
          )
        })}
      </ul>
      {editing && (
        <SpanDialog
          key={editing.id}
          spans={spans}
          span={editing}
          onClose={() => setEditing(undefined)}
        />
      )}
      {deleting && (
        <NewDialog
          title={say('delete-title')}
          closable={!busy}
          onClose={() => setDeleting(undefined)}
          footer={
            <button
              type="button"
              disabled={busy}
              className={newButtonLook(
                'primary',
                'h-9 bg-n-danger px-4 text-n-sm hover:bg-n-danger',
              )}
              onClick={() =>
                void spans.remove(deleting).then((done) => {
                  if (done) setDeleting(undefined)
                })
              }
            >
              {busy ? say('deleting') : say('delete-confirm')}
            </button>
          }
        >
          <p className="text-n-sm">
            {say('delete-body', { when: nameOf(deleting) })}
          </p>
          {spans.error && (
            <p role="alert" className="mt-2 text-n-sm text-n-danger">
              {spans.error}
            </p>
          )}
        </NewDialog>
      )}
    </>
  )
}
