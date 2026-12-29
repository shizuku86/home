import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'

import { dayLabel } from '#/components/sleep-analysis/day-label'
import type { Walk } from '#/lib/walk/walk-types'
import { dayOfWalk, minutesOf } from '#/lib/walk/walks'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import type { Walks } from './use-walks'
import { WalkDialog } from './walk-dialog'
import { lengthText, whenText } from './walk-words'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

const icon =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-n-muted hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50'

/** Walks, each corrected in a window, or deleted after asking. */
export function WalkList({
  label,
  walks,
  shown,
  withDay = false,
}: {
  label: string
  walks: Walks
  shown: Walk[]
  /** Said of each, where they are of many days. */
  withDay?: boolean
}) {
  const [editing, setEditing] = useState<Walk>()
  const [deleting, setDeleting] = useState<Walk>()
  const { busy, now, records } = walks
  const nameOf = (walk: Walk) =>
    [
      withDay && records && dayLabel(dayOfWalk(walk, records.dayStartHour)),
      whenText(walk, now),
    ]
      .filter(Boolean)
      .join(' ')
  return (
    <>
      <ul aria-label={label}>
        {shown.map((walk) => {
          const when = nameOf(walk)
          const minutes = minutesOf(walk)
          return (
            <li
              key={walk.id}
              className="flex items-center gap-2 border-b border-n-line py-1.5 text-n-sm last:border-b-0"
            >
              <span className="min-w-0 flex-1 text-n-muted tabular-nums">
                {when}
              </span>
              <span className="shrink-0 font-bold tabular-nums">
                {minutes !== undefined && lengthText(minutes)}
              </span>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={say('edit-of', { when })}
                title={say('edit')}
                disabled={busy}
                className={icon}
                onClick={() => setEditing(walk)}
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
                onClick={() => setDeleting(walk)}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </li>
          )
        })}
      </ul>
      {editing && (
        <WalkDialog
          key={editing.id}
          walks={walks}
          walk={editing}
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
                void walks
                  .change((engine) => engine.walks.remove(deleting), {
                    done: say('deleted'),
                    failed: say('delete-failed'),
                  })
                  .then((done) => {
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
          {walks.error && (
            <p role="alert" className="mt-2 text-n-sm text-n-danger">
              {walks.error}
            </p>
          )}
        </NewDialog>
      )}
    </>
  )
}
