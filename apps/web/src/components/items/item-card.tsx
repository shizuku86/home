import { Button } from '#/components/ui/button'
import type { ItemView } from '#/lib/items/item-types'
import { statuses } from './item-statuses'

import { textOf } from '#/lib/text/text'
import itemsText from '#/text/items.gen'

const say = textOf(itemsText)
const dateLabel = (value: string | null) =>
  value ? new Date(value).toLocaleString('ja-JP') : say('item-card.text')

/** One item in the list, with what can be done to it. */
export function ItemCard({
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
  onStatus: (status: 'consumed' | 'discarded') => void
  onAcknowledge: () => void
  onDelete: () => void
}) {
  const due =
    item.status === 'active' &&
    !!item.remindAt &&
    Date.parse(item.remindAt) <= Date.now() &&
    !item.notifiedAt
  return (
    <article className="min-w-0 rounded-2xl border p-5">
      <h2 className="break-words text-lg font-semibold">{item.name}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {statuses[item.status]}
        {item.category ? ` · ${item.category}` : ''}
      </p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
        <dt>{say('item-card.dt')}</dt>
        <dd>{dateLabel(item.startedAt)}</dd>
        <dt>{say('item-card.dt-2')}</dt>
        <dd>
          {item.lifetimeDays === null
            ? say('item-card.text')
            : say('item-card.dd', { lifetimeDays: item.lifetimeDays })}
        </dd>
        <dt>{say('item-card.dt-3')}</dt>
        <dd>{dateLabel(item.expiresAt)}</dd>
        <dt>{say('item-card.dt-4')}</dt>
        <dd>
          {item.reminderLeadDays}
          {say('item-card.dd-2')}
        </dd>
        <dt>{say('item-card.dt-5')}</dt>
        <dd>{dateLabel(item.remindAt)}</dd>
        <dt>{say('item-card.dt-6')}</dt>
        <dd>{dateLabel(item.notifiedAt)}</dd>
      </dl>
      {item.notes && (
        <p className="mt-4 whitespace-pre-wrap break-words text-sm">
          {item.notes}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={onEdit}>
          {say('item-card.button')}
        </Button>
        {item.status === 'active' &&
          (['consumed', 'discarded'] as const).map((status) => (
            <Button
              key={status}
              variant="outline"
              disabled={busy}
              onClick={() => onStatus(status)}
            >
              {statuses[status]}
            </Button>
          ))}
        {due && (
          <Button disabled={busy} onClick={onAcknowledge}>
            {say('item-card.button-2')}
          </Button>
        )}
        <Button variant="outline" disabled={busy} onClick={onDelete}>
          {say('item-card.button-3')}
        </Button>
      </div>
    </article>
  )
}
