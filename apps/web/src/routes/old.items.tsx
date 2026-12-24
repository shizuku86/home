import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Package, Plus } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { BackLink } from '#/components/back-link'
import { ConfirmDialog } from '#/components/confirm-dialog'
import { ItemCard } from '#/components/items/item-card'
import { ItemForm } from '#/components/items/item-form'
import { statuses } from '#/components/items/item-statuses'
import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { RecordPager } from '#/components/records/record-pager'
import { SpaceGate } from '#/components/space-gate'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { changedFields } from '#/lib/items'
import type { ItemStatus, ItemView } from '#/lib/items/item-types'
import { itemsRoute } from '#/lib/items-route'
import type { ItemFilter, SealedItems } from '#/lib/sealed-items'
import { spaceCall } from '#/lib/sealed-space/space-call'
import type { ListPage } from '#/lib/sealed-records/list-page'
import { useRecordList } from '#/lib/use-record-list'

import { textOf } from '#/lib/text/text'
import itemsText from '#/text/items.gen'

const say = textOf(itemsText)
export const Route = createFileRoute('/old/items')({ component: GatedItems })

function GatedItems() {
  return (
    <SpaceGate
      route={itemsRoute}
      title={say('items.title')}
      opening={say('items.opening')}
    >
      <Items />
    </SpaceGate>
  )
}

/** A change of the items open now. */
const change = (work: (items: SealedItems) => Promise<unknown>) =>
  spaceCall(itemsRoute, work)

/** The items the list's filter picks. */
function filterOf(filter: string): ItemFilter {
  if (filter === 'due') return { due: true }
  if (filter === 'all') return {}
  return { status: filter as ItemStatus }
}

function Items() {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const [filter, setFilter] = useState('active')
  const read = useCallback(
    (page: ListPage) =>
      spaceCall(itemsRoute, (items) => items.list(filterOf(filter), page)),
    [filter],
  )
  const list = useRecordList({ owner: userId, read })
  const [editor, setEditor] = useState<{ item?: ItemView } | null>(null)
  /** The item asked about, before it is deleted. */
  const [deleting, setDeleting] = useState<ItemView | null>(null)
  // Nothing typed for one account is left open for the next.
  useEffect(() => {
    setEditor(null)
    setDeleting(null)
  }, [userId])

  async function mutate(action: () => Promise<unknown>, done: string) {
    const changed = await list.run(action, {
      done,
      failed: say('items.failed'),
    })
    if (changed) {
      setEditor(null)
      list.showFirst()
    }
    return changed
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/old">{say('items.back-link')}</BackLink>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Package className="size-4" /> Items
          </p>
          <h1 className="mt-1 text-3xl font-semibold">{say('items.title')}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{say('items.p')}</p>
        </div>
        <Button
          disabled={list.busy}
          onClick={() => {
            setEditor({})
            list.clearMessages()
          }}
        >
          <Plus /> {say('item-form.h2-2')}
        </Button>
      </header>
      <p className="mt-5 text-sm text-muted-foreground">{say('items.p-2')}</p>
      <RecordMessages error={list.error} notice={list.notice} />
      {editor && (
        <ItemForm
          key={editor.item?.id ?? 'new'}
          item={editor.item}
          busy={list.busy}
          onCancel={() => setEditor(null)}
          onSave={(input) => {
            const original = editor.item
            const patch = original ? changedFields(original, input) : input
            if (Object.keys(patch).length === 0) {
              setEditor(null)
              return
            }
            void mutate(
              () =>
                original
                  ? change((items) => items.update(original.id, patch))
                  : change((items) => items.create(patch)),
              original ? say('items.mutate') : say('items.mutate-2'),
            )
          }}
        />
      )}
      <section className="mt-8" aria-label={say('items.aria-label')}>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            {say('items.label')}
            <select
              className={`${inputClassName} ml-2 w-auto`}
              value={filter}
              disabled={list.busy}
              onChange={(event) => {
                setFilter(event.target.value)
                list.setOffset(0)
              }}
            >
              <option value="active">{say('item-statuses.active')}</option>
              <option value="due">{say('items.option')}</option>
              <option value="consumed">{say('item-statuses.consumed')}</option>
              <option value="discarded">
                {say('item-statuses.discarded')}
              </option>
              <option value="all">{say('items.option-2')}</option>
            </select>
          </label>
          <Button
            variant="outline"
            disabled={list.loading || list.busy}
            onClick={list.reload}
          >
            {say('items.button')}
          </Button>
        </div>
        {list.loading ? (
          <Loading className="mt-6" />
        ) : list.error ? (
          <p className="mt-6 text-sm">{say('items.p-3')}</p>
        ) : list.records.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            {say('items.p-4')}
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {list.records.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                busy={list.busy}
                onEdit={() => {
                  setEditor({ item })
                  list.setError('')
                }}
                onStatus={(status) =>
                  void mutate(
                    () => change((items) => items.update(item.id, { status })),
                    say('items.mutate-3', { value: statuses[status] }),
                  )
                }
                onAcknowledge={() =>
                  void mutate(
                    () => change((items) => items.acknowledge(item.id)),
                    say('items.mutate-4'),
                  )
                }
                onDelete={() => {
                  list.clearMessages()
                  setDeleting(item)
                }}
              />
            ))}
          </div>
        )}
        <RecordPager list={list} />
      </section>
      <ConfirmDialog
        open={!!deleting}
        title={say('items.title-2')}
        confirmLabel={say('items.confirm-label')}
        workingLabel={say('items.working-label')}
        working={list.busy}
        error={list.error}
        onConfirm={() => {
          if (!deleting) return
          void mutate(
            () => change((items) => items.remove(deleting.id)),
            say('items.mutate-5'),
          ).then((deleted) => {
            if (deleted) setDeleting(null)
          })
        }}
        onClose={() => setDeleting(null)}
      >
        <p>
          {say('items.p-5')}
          {deleting?.name}
          {say('items.p-6')}
        </p>
      </ConfirmDialog>
    </main>
  )
}
