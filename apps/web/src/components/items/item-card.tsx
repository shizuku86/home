import { Button } from '#/components/ui/button'
import type { ItemView } from '#/lib/items/item-types'
import { statuses } from './item-statuses'

const dateLabel = (value: string | null) =>
  value ? new Date(value).toLocaleString('ja-JP') : '未設定'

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
        <dt>使用開始</dt>
        <dd>{dateLabel(item.startedAt)}</dd>
        <dt>使用日数</dt>
        <dd>
          {item.lifetimeDays === null ? '未設定' : `${item.lifetimeDays}日`}
        </dd>
        <dt>期限</dt>
        <dd>{dateLabel(item.expiresAt)}</dd>
        <dt>事前通知</dt>
        <dd>{item.reminderLeadDays}日前</dd>
        <dt>通知時刻</dt>
        <dd>{dateLabel(item.remindAt)}</dd>
        <dt>確認済み</dt>
        <dd>{dateLabel(item.notifiedAt)}</dd>
      </dl>
      {item.notes && (
        <p className="mt-4 whitespace-pre-wrap break-words text-sm">
          {item.notes}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={onEdit}>
          編集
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
            通知を確認済みにする
          </Button>
        )}
        <Button variant="outline" disabled={busy} onClick={onDelete}>
          削除
        </Button>
      </div>
    </article>
  )
}
