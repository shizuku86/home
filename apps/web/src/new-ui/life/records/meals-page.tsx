import { useCallback, useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus, Trash2 } from 'lucide-react'

import type { FoodKind, FoodRecord } from '#/components/meals/food-record'
import { PhotoImage } from '#/components/photos/photo-image'
import { saveFoodRecord } from '#/components/meals/save-food-record'
import { authClient } from '#/lib/auth-client'
import { foodPhotoUrl, foodRoute } from '#/lib/food'
import { mealNutrients, mealText } from '#/lib/food/food-items'
import type { FoodView } from '#/lib/food/food-types'
import { spaceCall } from '#/lib/sealed-space/space-call'
import type { ListPage } from '#/lib/sealed-records/list-page'
import {
  lastRecordOffset,
  recordPageSize,
  useRecordList,
} from '#/lib/use-record-list'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../../new-button-look'
import { NewChoice } from '../../new-choice'
import { NewDialog } from '../../new-dialog'
import { MealDialog } from './meal-dialog'
import { MealNutrientsDialog } from './meal-nutrients-dialog'
import { movedText } from './moved-text'
import { nutrientsLine } from './nutrients-line'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

const yen = (value: number) =>
  say('meals.yen', {
    yen: value.toLocaleString('ja-JP', { maximumFractionDigits: 2 }),
  })

/**
 * 食事 (試作, docs/new-ui.md): the meal records or the cooking records
 * (a radio), the newest first, each added and edited in a window with
 * its photos. The records are those of the current page (`/meals`).
 */
export function MealsPage() {
  const userId = authClient.useSession().data?.user.id
  const [kind, setKind] = useState<FoodKind>('meals')
  /** What came from ChatGPT as the list was read. */
  const [moved, setMoved] = useState('')
  const read = useCallback(
    (page: ListPage) =>
      spaceCall(foodRoute, async (food) => {
        // Not read (offline, say), the list is as it was.
        const came = await food.moveInbox().catch(() => undefined)
        const said = came && movedText(came)
        if (said) setMoved(said)
        return food.list(kind, page)
      }),
    [kind],
  )
  const list = useRecordList({ owner: userId, read })
  const [editor, setEditor] = useState<{
    /** Which window this is: kept when a new record gets its id. */
    key: string
    record?: FoodRecord
  }>()
  /** The record asked about before it is deleted. */
  const [deleting, setDeleting] = useState<FoodView>()
  // Nothing typed for one account is left open for the next.
  useEffect(() => {
    setEditor(undefined)
    setDeleting(undefined)
    setMoved('')
  }, [userId])
  const { records, offset, busy } = list
  const cooking = kind === 'cooking'
  return (
    <div>
      <div className="border-b border-n-line px-4 py-3">
        <p className="text-n-sm text-n-muted">{say('meals.lead')}</p>
        <Link
          to="/life/foods"
          className="mt-1 inline-block text-n-sm text-n-accent hover:underline"
        >
          {say('meals.foods-link')}
        </Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <NewChoice<FoodKind>
            legend={say('meals.kind')}
            legendHidden
            options={[
              { value: 'meals', label: say('meals.kind-meals') },
              { value: 'cooking', label: say('meals.kind-cooking') },
            ]}
            value={kind}
            disabled={busy}
            onChange={(value) => {
              setKind(value)
              list.setOffset(0)
              list.clearMessages()
            }}
          />
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={busy}
            className={newButtonLook(
              'primary',
              'h-9 shrink-0 gap-1 px-4 text-n-sm',
            )}
            onClick={() => {
              list.clearMessages()
              setEditor({ key: crypto.randomUUID() })
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {cooking ? say('meals.add-cooking') : say('meals.add-meals')}
          </button>
        </div>
      </div>
      <p
        role={list.error ? 'alert' : 'status'}
        className={cn(
          'min-h-5 px-4 pt-2 text-n-sm',
          list.error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {list.error || list.notice || moved}
      </p>
      {list.loading ? (
        <p role="status" className="px-4 py-6 text-n-sm text-n-muted">
          {say('meals.loading')}
        </p>
      ) : !records.length ? (
        list.error ? (
          <div className="px-4 py-6">
            <p className="text-n-sm text-n-muted">{say('meals.load-failed')}</p>
            <button
              type="button"
              className={newButtonLook('secondary', 'mt-2 h-9 px-4 text-n-sm')}
              onClick={list.reload}
            >
              {say('meals.reload')}
            </button>
          </div>
        ) : (
          <p className="px-4 py-10 text-center text-n-muted">
            {say('meals.empty')}
          </p>
        )
      ) : (
        <ul
          aria-label={
            cooking ? say('meals.list-cooking') : say('meals.list-meals')
          }
        >
          {records.map((record) => (
            <MealRow
              key={record.id}
              record={record}
              cooking={cooking}
              busy={busy}
              onEdit={() => {
                list.clearMessages()
                setEditor({ key: record.id, record })
              }}
              onDelete={() => {
                list.clearMessages()
                setDeleting(record)
              }}
            />
          ))}
        </ul>
      )}
      {(offset > 0 || records.length >= recordPageSize) && (
        <div className="flex items-center justify-center gap-3 px-4 py-4">
          <button
            type="button"
            disabled={busy || list.loading || offset === 0}
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={() =>
              list.setOffset((value) => Math.max(0, value - recordPageSize))
            }
          >
            {say('meals.prev')}
          </button>
          <span className="text-n-sm text-n-muted">
            {say('meals.page', { page: offset / recordPageSize + 1 })}
          </span>
          <button
            type="button"
            disabled={
              busy ||
              list.loading ||
              !!list.error ||
              records.length < recordPageSize ||
              offset + recordPageSize > lastRecordOffset
            }
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={() => list.setOffset((value) => value + recordPageSize)}
          >
            {say('meals.next')}
          </button>
        </div>
      )}
      {editor && (
        <MealDialog
          key={`${kind}-${editor.key}`}
          kind={kind}
          record={editor.record}
          busy={busy}
          error={list.error}
          onClose={() => setEditor(undefined)}
          onSave={(input, photos) =>
            void list
              .run(
                () =>
                  saveFoodRecord({
                    kind,
                    existing: editor.record,
                    input,
                    photos,
                    // From here on the window edits the saved record, so
                    // a second try after a failed photo adds no record.
                    onRecordSaved: (saved) =>
                      setEditor(
                        (current) => current && { ...current, record: saved },
                      ),
                  }),
                {
                  done: say('meals.saved'),
                  failed: say('meals.save-failed'),
                },
              )
              .then((saved) => {
                if (!saved) return
                setEditor(undefined)
                list.showFirst()
              })
          }
        />
      )}
      {deleting && (
        <NewDialog
          title={say('meals.delete-title', { content: mealText(deleting) })}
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
                void list
                  .run(
                    () =>
                      spaceCall(foodRoute, (food) =>
                        // A change made elsewhere since the list was read
                        // is not deleted unseen.
                        food.remove(kind, deleting.id, deleting.updatedAt),
                      ),
                    {
                      done: say('meals.deleted'),
                      failed: say('meals.delete-failed'),
                    },
                  )
                  .then((deleted) => {
                    if (!deleted) return
                    setDeleting(undefined)
                    // The last record of a later page: the page before.
                    if (records.length === 1 && offset > 0)
                      list.setOffset((value) =>
                        Math.max(0, value - recordPageSize),
                      )
                    else list.reload()
                  })
              }
            >
              {busy ? say('meals.deleting') : say('meals.delete-confirm')}
            </button>
          }
        >
          <p className="text-n-sm">
            {say('meals.delete-when', { day: deleting.recordedOn })}
          </p>
          <p className="mt-1 text-n-sm">
            {deleting.photos.length
              ? say('meals.delete-body-photos', {
                  count: deleting.photos.length,
                })
              : say('meals.delete-body')}
          </p>
          {list.error && (
            <p role="alert" className="mt-2 text-n-sm text-n-danger">
              {list.error}
            </p>
          )}
        </NewDialog>
      )}
    </div>
  )
}

/** One record: its photos, day, what was eaten and what it cost. */
function MealRow({
  record,
  cooking,
  busy,
  onEdit,
  onDelete,
}: {
  record: FoodRecord
  cooking: boolean
  busy: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const text = mealText(record)
  const nutrients = nutrientsLine(mealNutrients(record.items))
  const [showing, setShowing] = useState(false)
  return (
    <li aria-label={text} className="border-b border-n-line px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-n-xs text-n-muted">{record.recordedOn}</p>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={say('meals.delete-of', { content: text })}
          title={say('meals.delete')}
          disabled={busy}
          className="-mt-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-n-muted hover:bg-n-surface hover:text-n-danger focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50"
          onClick={onDelete}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      </div>
      <p className="mt-0.5 font-bold break-words whitespace-pre-wrap">{text}</p>
      <p className="mt-1 text-n-sm">
        <span className="text-n-muted">
          {cooking ? say('meals.cost') : say('meals.amount')}
        </span>{' '}
        <span className="tabular-nums">{yen(record.amount)}</span>
      </p>
      {nutrients && (
        <p className="mt-1 text-n-xs text-n-muted tabular-nums">{nutrients}</p>
      )}
      {cooking && (
        <>
          <p className="text-n-sm text-n-muted tabular-nums">
            {say('meals.times', { count: record.timesEaten ?? 0 })}
            {` ${say('meals.between')} `}
            {record.costPerMeal == null
              ? say('meals.per-meal-none')
              : say('meals.per-meal', { yen: yen(record.costPerMeal) })}
          </p>
          {record.recipe && (
            // The whole recipe is in the window 編集 opens.
            <p className="mt-1 line-clamp-3 text-n-sm break-words whitespace-pre-wrap">
              <span className="text-n-muted">{say('meals.recipe')}</span>{' '}
              {record.recipe}
            </p>
          )}
        </>
      )}
      {!!record.photos?.length && (
        <ul
          aria-label={say('meals.photos', { content: text })}
          className="mt-2 flex gap-2 overflow-x-auto"
        >
          {record.photos.map((photo, index) => (
            <li key={photo.id} className="shrink-0">
              <PhotoImage
                url={photo.url}
                open={foodPhotoUrl}
                alt={say('meals.photo', {
                  content: text,
                  index: index + 1,
                })}
                blank="bg-n-surface"
                className="size-24 rounded-lg border border-n-line object-cover"
              />
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={say('meals.edit-of', { content: text })}
        disabled={busy}
        className={newButtonLook('secondary', 'mt-2 h-8 px-3 text-n-xs')}
        onClick={onEdit}
      >
        {say('meals.edit')}
      </button>
      {nutrients && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={say('meals.nutrients-of', { content: text })}
          className={newButtonLook('secondary', 'mt-2 ml-2 h-8 px-3 text-n-xs')}
          onClick={() => setShowing(true)}
        >
          {say('meals.nutrients')}
        </button>
      )}
      {showing && (
        <MealNutrientsDialog meal={record} onClose={() => setShowing(false)} />
      )}
    </li>
  )
}
