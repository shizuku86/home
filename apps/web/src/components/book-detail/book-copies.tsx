import { MapPin } from 'lucide-react'
import { formatPrice, priceDraft, priceValue } from '#/components/price-input'
import { formatLabel, statusLabel } from './labels'
import type { BookCopy } from './types'

/** The copies owned of a book (所持情報). */
export function BookCopies({ copies }: { copies: BookCopy[] }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">所持情報</h2>
      <div className="mt-4 grid gap-3">
        {copies.map((copy) => (
          <article className="rounded-xl border p-4" key={copy.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">
                {formatLabel(copy.format)} · {copy.quantity}冊
              </p>
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs">
                {statusLabel(copy.status)}
              </span>
            </div>
            {copy.locationName && (
              <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="size-4" /> {copy.locationName}
              </p>
            )}
            {copy.acquiredDate && (
              <p className="mt-2 text-sm text-muted-foreground">
                入手日：{copy.acquiredDate}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {copy.acquisitionCondition === 'used' && (
                <span className="rounded-full bg-amber-100 px-2 py-1 font-medium text-amber-900">
                  中古
                </span>
              )}
              {copy.acquisitionCondition === 'new' && (
                <span className="rounded-full bg-blue-100 px-2 py-1 font-medium text-blue-900">
                  新品
                </span>
              )}
              <span className="rounded-full bg-muted px-2 py-1">
                購入価格{' '}
                {formatPrice(
                  priceValue(priceDraft(copy.purchasePrice, copy.priceStatus)),
                )}
              </span>
            </div>
            {copy.notes && <p className="mt-2 text-sm">{copy.notes}</p>}
          </article>
        ))}
      </div>
    </section>
  )
}
