import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'

import { quantityText } from '#/lib/food/food-items'
import type { FoodItem } from '#/lib/food/food-items'
import type { SealedFoodItems } from '#/lib/food/sealed-food-items'
import { cn } from '#/lib/utils'
import { NewButton } from '../../new-button'
import { NewDialog } from '../../new-dialog'
import { FoodItemDialog } from './food-item-dialog'
import { movedText } from './moved-text'
import { nutrientsLine } from './nutrients-line'
import { useFoodItems } from './use-food-items'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

type ChangeFoodItems = (
  work: (items: SealedFoodItems) => Promise<unknown>,
  messages: { done: string; failed: string },
) => Promise<boolean>

type Open =
  | { what: 'add' }
  | { what: 'edit'; food: FoodItem }
  | { what: 'delete'; food: FoodItem }

/**
 * いつもの食べ物・飲み物 (docs/meals-api.md): foods and drinks had again and
 * again, such as 納豆 50g or 麦茶 500ml, kept once and chosen when a meal is
 * recorded. Each is added and changed in a window; deleting one asks first and leaves the meals
 * it was eaten at as they were.
 */
export function FoodItemsPage() {
  const { foods, moved, busy, change, error, notice } = useFoodItems()
  const said = error || notice || movedText(moved)
  const [open, setOpen] = useState<Open>()
  return (
    <div>
      <div className="flex items-start justify-between gap-3 border-b border-n-line px-4 py-3">
        <div className="min-w-0">
          <p className="text-n-sm text-n-muted">{say('foods.lead')}</p>
          <Link
            to="/settings/assistant"
            className="mt-1 inline-block text-n-sm text-n-accent hover:underline"
          >
            {say('foods.from-chatgpt')}
          </Link>
        </div>
        <NewButton
          disabled={busy || !foods}
          className="h-9 shrink-0 gap-1 px-4 text-n-sm"
          onClick={() => setOpen({ what: 'add' })}
        >
          <Plus aria-hidden="true" className="size-4" />
          {say('foods.add')}
        </NewButton>
      </div>
      <p
        role={error ? 'alert' : 'status'}
        className={cn(
          'px-4 text-n-sm',
          error ? 'text-n-danger' : 'text-n-muted',
          said && 'py-2',
        )}
      >
        {said}
      </p>
      {!foods ? (
        <p role="status" className="px-4 py-6 text-n-sm text-n-muted">
          {say('meals.loading')}
        </p>
      ) : !foods.length ? (
        <p className="px-4 py-10 text-center text-n-muted">
          {say('foods.empty')}
        </p>
      ) : (
        <ul aria-label={say('foods.list')}>
          {foods.map((food) => (
            <li
              key={food.id}
              aria-label={food.name}
              className="flex items-center gap-3 border-b border-n-line px-4 py-3"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{food.name}</span>
                <span className="block text-n-sm text-n-muted tabular-nums">
                  {quantityText(food)}
                  {` ${say('meals.between')} `}
                  {food.price === null
                    ? say('foods.no-price')
                    : say('meals.yen', {
                        yen: food.price.toLocaleString('ja-JP'),
                      })}
                </span>
                {food.nutrients && (
                  <span className="line-clamp-3 text-n-xs text-n-muted tabular-nums">
                    {nutrientsLine(food.nutrients)}
                  </span>
                )}
              </span>
              <NewButton
                look="secondary"
                disabled={busy}
                aria-label={say('foods.edit-of', { name: food.name })}
                className="h-8 px-3 text-n-xs"
                onClick={() => setOpen({ what: 'edit', food })}
              >
                {say('meals.edit')}
              </NewButton>
              <NewButton
                look="secondary"
                disabled={busy}
                aria-label={say('foods.delete-of', { name: food.name })}
                className="h-8 px-3 text-n-xs text-n-danger"
                onClick={() => setOpen({ what: 'delete', food })}
              >
                {say('meals.delete')}
              </NewButton>
            </li>
          ))}
        </ul>
      )}
      {(open?.what === 'add' || open?.what === 'edit') && (
        <FoodItemDialog
          title={
            open.what === 'edit'
              ? say('foods.form-edit')
              : say('foods.form-add')
          }
          food={open.what === 'edit' ? open.food : undefined}
          busy={busy}
          onSave={(fields, id) =>
            change(
              (items) =>
                open.what === 'edit'
                  ? items.update(open.food, fields)
                  : items.add(id, fields),
              { done: say('foods.saved'), failed: say('meals.save-failed') },
            )
          }
          onClose={() => setOpen(undefined)}
        />
      )}
      {open?.what === 'delete' && (
        <FoodItemDeleteDialog
          food={open.food}
          onChange={change}
          onClose={() => setOpen(undefined)}
        />
      )}
    </div>
  )
}

/** Asks before deleting a food; the meals keep what they recorded. */
function FoodItemDeleteDialog({
  food,
  onChange,
  onClose,
}: {
  food: FoodItem
  onChange: ChangeFoodItems
  onClose: () => void
}) {
  const [deleting, setDeleting] = useState(false)
  return (
    <NewDialog
      title={say('foods.delete-title', { name: food.name })}
      closable={!deleting}
      onClose={onClose}
      footer={
        <NewButton
          disabled={deleting}
          className="h-9 bg-n-danger px-4 text-n-sm text-white hover:bg-n-danger hover:opacity-85"
          onClick={() => {
            setDeleting(true)
            void onChange((items) => items.remove(food), {
              done: say('meals.deleted'),
              failed: say('meals.delete-failed'),
            }).then((deleted) => {
              setDeleting(false)
              if (deleted) onClose()
            })
          }}
        >
          {deleting ? say('meals.deleting') : say('meals.delete-confirm')}
        </NewButton>
      }
    >
      <p className="text-n-sm leading-[1.6]">{say('foods.delete-body')}</p>
    </NewDialog>
  )
}
