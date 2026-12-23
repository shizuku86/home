import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'

import { authClient } from '#/lib/auth-client'
import { changedFields } from '#/lib/items'
import type { ItemStatus, ItemView } from '#/lib/items/item-types'
import { itemsRoute } from '#/lib/items-route'
import type { ItemFilter, SealedItems } from '#/lib/sealed-items'
import { spaceCall } from '#/lib/sealed-space/space-call'
import type { ListPage } from '#/lib/sealed-records/list-page'
import {
  lastRecordOffset,
  recordPageSize,
  useRecordList,
} from '#/lib/use-record-list'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewChoice } from '../new-choice'
import { NewDialog } from '../new-dialog'
import { ItemDialog } from './item-dialog'

import { textOf } from '#/lib/text/text'
import newItemsText from '#/text/new-items.gen'

const say = textOf(newItemsText)

type Filter = 'active' | 'due' | 'consumed' | 'discarded' | 'all'

const filterOf = (filter: Filter): ItemFilter =>
  filter === 'due' ? { due: true } : filter === 'all' ? {} : { status: filter }

const change = (work: (items: SealedItems) => Promise<unknown>) =>
  spaceCall(itemsRoute, work)

const dateText = (value: string) =>
  new Date(value).toLocaleString('ja-JP', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

/** The window open: one item's form, or asking before deleting it. */
type ItemWindow =
  { kind: 'form'; item?: ItemView } | { kind: 'delete'; item: ItemView }

/**
 * 日用品 (試作, docs/new-ui.md): the items in use (or as chosen above
 * them), each with when it started, when it runs out and when it is told
 * of; 品目を登録 and 編集 open a window, and deleting asks in one.
 */
export function ItemsPage() {
  const userId = authClient.useSession().data?.user.id
  const [filter, setFilter] = useState<Filter>('active')
  const read = useCallback(
    (page: ListPage) =>
      spaceCall(itemsRoute, (items) => items.list(filterOf(filter), page)),
    [filter],
  )
  const list = useRecordList({ owner: userId, read })
  const [open, setOpen] = useState<ItemWindow>()
  // Nothing typed for one account is left open for the next.
  useEffect(() => setOpen(undefined), [userId])

  const mutate = async (action: () => Promise<unknown>, done: string) => {
    const changed = await list.run(action, { done, failed: say('failed') })
    if (changed) {
      setOpen(undefined)
      list.showFirst()
    }
  }

  return (
    <div>
      <div className="border-b border-n-line px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <p className="text-n-sm text-n-muted">{say('lead')}</p>
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={list.busy}
            className={newButtonLook(
              'primary',
              'h-9 shrink-0 gap-1 px-4 text-n-sm',
            )}
            onClick={() => {
              list.clearMessages()
              setOpen({ kind: 'form' })
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {say('add')}
          </button>
        </div>
        <NewChoice<Filter>
          className="mt-3 sm:max-w-md"
          legend={say('filter')}
          // Five choices: on a phone they share the width, unnamed.
          legendClassName="hidden sm:inline"
          fill
          options={(
            ['active', 'due', 'consumed', 'discarded', 'all'] as const
          ).map((value) => ({ value, label: say(`filter.${value}`) }))}
          value={filter}
          disabled={list.busy}
          onChange={(next) => {
            setFilter(next)
            list.setOffset(0)
          }}
        />
        <p
          role={list.error ? 'alert' : 'status'}
          className={cn(
            'mt-2 min-h-5 text-n-sm',
            list.error ? 'text-n-danger' : 'text-n-muted',
          )}
        >
          {list.error || list.notice}
        </p>
      </div>
      {list.loading ? (
        <p role="status" className="px-4 py-6 text-n-sm text-n-muted">
          {say('loading')}
        </p>
      ) : list.error && list.records.length === 0 ? (
        <div className="px-4 py-6">
          <p className="text-n-sm text-n-muted">{say('load-failed')}</p>
          <button
            type="button"
            className={newButtonLook('secondary', 'mt-2 h-9 px-4 text-n-sm')}
            onClick={list.reload}
          >
            {say('reload')}
          </button>
        </div>
      ) : list.records.length === 0 ? (
        <p className="px-4 py-10 text-center text-n-muted">{say('empty')}</p>
      ) : (
        <ul aria-label={say('list')}>
          {list.records.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              busy={list.busy}
              onEdit={() => {
                list.clearMessages()
                setOpen({ kind: 'form', item })
              }}
              onStatus={(status) =>
                void mutate(
                  () => change((items) => items.update(item.id, { status })),
                  say('done.status', { status: say(`status.${status}`) }),
                )
              }
              onAcknowledge={() =>
                void mutate(
                  () => change((items) => items.acknowledge(item.id)),
                  say('done.acknowledged'),
                )
              }
              onDelete={() => {
                list.clearMessages()
                setOpen({ kind: 'delete', item })
              }}
            />
          ))}
        </ul>
      )}
      <Pager
        shown={list.offset > 0 || list.records.length >= recordPageSize}
        page={list.offset / recordPageSize + 1}
        canPrev={!list.busy && !list.loading && list.offset > 0}
        canNext={
          !list.busy &&
          !list.loading &&
          !list.error &&
          list.records.length >= recordPageSize &&
          list.offset + recordPageSize <= lastRecordOffset
        }
        onPrev={() =>
          list.setOffset((value) => Math.max(0, value - recordPageSize))
        }
        onNext={() => list.setOffset((value) => value + recordPageSize)}
      />

      {open?.kind === 'form' && (
        <ItemDialog
          key={open.item?.id ?? 'new'}
          item={open.item}
          busy={list.busy}
          error={list.error}
          onClose={() => setOpen(undefined)}
          onSave={(input) => {
            const original = open.item
            const patch = original ? changedFields(original, input) : input
            if (Object.keys(patch).length === 0) {
              setOpen(undefined)
              return
            }
            void mutate(
              () =>
                original
                  ? change((items) => items.update(original.id, patch))
                  : change((items) => items.create(patch)),
              original ? say('done.saved') : say('done.added'),
            )
          }}
        />
      )}
      {open?.kind === 'delete' && (
        <NewDialog
          title={say('delete.title', { name: open.item.name })}
          closable={!list.busy}
          onClose={() => setOpen(undefined)}
          footer={
            <button
              type="button"
              disabled={list.busy}
              className={newButtonLook(
                'primary',
                'h-9 bg-n-danger px-4 text-n-sm hover:bg-n-danger',
              )}
              onClick={() =>
                void mutate(
                  () => change((items) => items.remove(open.item.id)),
                  say('done.deleted'),
                )
              }
            >
              {list.busy ? say('delete.working') : say('delete.confirm')}
            </button>
          }
        >
          <p className="text-n-sm">{say('delete.body')}</p>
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

/** One item: its name and state, its dates, and what can be done to it. */
function ItemRow({
  item,
  busy,
  onEdit,
  onStatus,
  onAcknowledge,
  onDelete,
}: {
  item: ItemView
  busy: boolean
  onEdit: () => void
  onStatus: (status: Exclude<ItemStatus, 'active'>) => void
  onAcknowledge: () => void
  onDelete: () => void
}) {
  const due =
    item.status === 'active' &&
    !!item.remindAt &&
    Date.parse(item.remindAt) <= Date.now() &&
    !item.notifiedAt
  const facts = [
    item.category,
    item.startedAt && say('started', { date: dateText(item.startedAt) }),
    item.lifetimeDays !== null && say('lifetime', { days: item.lifetimeDays }),
    item.expiresAt && say('expires', { date: dateText(item.expiresAt) }),
    item.remindAt
      ? say('remind', { date: dateText(item.remindAt) })
      : item.reminderLeadDays > 0 &&
        say('lead-days', { days: item.reminderLeadDays }),
  ].filter(Boolean)
  const small = 'h-8 px-3 text-n-xs'
  return (
    <li aria-label={item.name} className="border-b border-n-line px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <p className="font-bold [overflow-wrap:anywhere]">{item.name}</p>
        <span className="shrink-0 rounded-full bg-n-surface px-2 py-0.5 text-n-xs text-n-muted">
          {say(`status.${item.status}`)}
        </span>
      </div>
      {facts.length > 0 && (
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-n-sm text-n-muted">
          {facts.map((fact) => (
            <span key={String(fact)}>{fact}</span>
          ))}
        </p>
      )}
      {item.notes && (
        <p className="mt-1 text-n-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
          {item.notes}
        </p>
      )}
      {due && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-n-surface px-3 py-2">
          <p className="text-n-sm">{say('due')}</p>
          <button
            type="button"
            disabled={busy}
            className={newButtonLook('primary', small)}
            onClick={onAcknowledge}
          >
            {say('acknowledge')}
          </button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={busy}
          className={newButtonLook('secondary', small)}
          onClick={onEdit}
        >
          {say('edit')}
        </button>
        {item.status === 'active' && (
          <>
            <button
              type="button"
              disabled={busy}
              className={newButtonLook('secondary', small)}
              onClick={() => onStatus('consumed')}
            >
              {say('consume')}
            </button>
            <button
              type="button"
              disabled={busy}
              className={newButtonLook('secondary', small)}
              onClick={() => onStatus('discarded')}
            >
              {say('discard')}
            </button>
          </>
        )}
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={busy}
          className={newButtonLook('secondary', cn(small, 'text-n-danger'))}
          onClick={onDelete}
        >
          {say('delete')}
        </button>
      </div>
    </li>
  )
}

function Pager({
  shown,
  page,
  canPrev,
  canNext,
  onPrev,
  onNext,
}: {
  /** There is more than one page; kept while one is read. */
  shown: boolean
  page: number
  canPrev: boolean
  canNext: boolean
  onPrev: () => void
  onNext: () => void
}) {
  if (!shown) return null
  return (
    <div className="flex items-center justify-center gap-3 px-4 py-4">
      <button
        type="button"
        disabled={!canPrev}
        className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
        onClick={onPrev}
      >
        {say('prev')}
      </button>
      <span className="text-n-sm text-n-muted">{say('page', { page })}</span>
      <button
        type="button"
        disabled={!canNext}
        className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
        onClick={onNext}
      >
        {say('next')}
      </button>
    </div>
  )
}
