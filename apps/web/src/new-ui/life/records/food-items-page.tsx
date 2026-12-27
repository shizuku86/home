import { useState } from 'react'
import { Plus } from 'lucide-react'

import {
  foodItemFieldsOf,
  foodItemLimits,
  quantityText,
} from '#/lib/food/food-items'
import type { FoodItem } from '#/lib/food/food-items'
import type { SealedFoodItems } from '#/lib/food/sealed-food-items'
import { cn } from '#/lib/utils'
import { NewButton } from '../../new-button'
import { NewDialog } from '../../new-dialog'
import { newFieldLook } from '../../new-field-look'
import { useFoodItems } from './use-food-items'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

type Change = (
  work: (items: SealedFoodItems) => Promise<unknown>,
  messages: { done: string; failed: string },
) => Promise<boolean>

type Open =
  | { what: 'add' }
  | { what: 'edit'; food: FoodItem }
  | { what: 'delete'; food: FoodItem }

/**
 * いつもの食べ物 (docs/meals.md): foods eaten again and again, such as
 * 納豆 50g, kept once and chosen when a meal is recorded. Each is added
 * and changed in a window; deleting one asks first and leaves the meals
 * it was eaten at as they were.
 */
export function FoodItemsPage() {
  const { foods, busy, change, error, notice } = useFoodItems()
  const [open, setOpen] = useState<Open>()
  return (
    <div>
      <div className="flex items-start justify-between gap-3 border-b border-n-line px-4 py-3">
        <p className="text-n-sm text-n-muted">{say('foods.lead')}</p>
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
          (error || notice) && 'py-2',
        )}
      >
        {error || notice}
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
          food={open.what === 'edit' ? open.food : undefined}
          busy={busy}
          onChange={change}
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

const labelLook = 'grid min-w-0 gap-1 text-n-xs font-bold text-n-muted'

/** いつものを追加 / いつものを変える: its name, how much, and its price. */
function FoodItemDialog({
  food,
  busy,
  onChange,
  onClose,
}: {
  food?: FoodItem
  busy: boolean
  onChange: Change
  onClose: () => void
}) {
  const [id] = useState(() => crypto.randomUUID())
  const [name, setName] = useState(food?.name ?? '')
  const [quantity, setQuantity] = useState(food ? String(food.quantity) : '')
  const [unit, setUnit] = useState(food?.unit ?? 'g')
  const [price, setPrice] = useState(
    food?.price == null ? '' : String(food.price),
  )
  const [working, setWorking] = useState(false)
  const priceValue = price.trim() === '' ? null : Number(price.trim())
  const fields = foodItemFieldsOf({
    name,
    quantity: quantity.trim() === '' ? undefined : Number(quantity.trim()),
    unit,
    price: priceValue,
  })
  const quantityWrong =
    quantity.trim() !== '' &&
    !foodItemFieldsOf({
      name: 'x',
      unit: '',
      quantity: Number(quantity),
      price: null,
    })
  const priceWrong =
    priceValue !== null &&
    !foodItemFieldsOf({ name: 'x', unit: '', quantity: 1, price: priceValue })
  const save = () => {
    if (!fields || working) return
    setWorking(true)
    void onChange(
      (items) => (food ? items.update(food, fields) : items.add(id, fields)),
      { done: say('foods.saved'), failed: say('meals.save-failed') },
    ).then((done) => {
      setWorking(false)
      if (done) onClose()
    })
  }
  return (
    <NewDialog
      title={food ? say('foods.form-edit') : say('foods.form-add')}
      closable={!working}
      onClose={onClose}
      footer={
        <NewButton
          disabled={busy || working || !fields}
          className="h-9 px-4 text-n-sm"
          onClick={save}
        >
          {working ? say('meals.form.saving') : say('meals.form.save')}
        </NewButton>
      }
    >
      <fieldset disabled={working} className="grid gap-4">
        <label className={labelLook}>
          {say('foods.name')}
          <input
            className={newFieldLook}
            maxLength={foodItemLimits.name}
            placeholder={say('foods.name-placeholder')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <label className={labelLook}>
            {say('foods.quantity')}
            <input
              inputMode="decimal"
              aria-invalid={quantityWrong || undefined}
              className={cn(newFieldLook, 'w-28')}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          <label className={labelLook}>
            {say('foods.unit')}
            <input
              className={cn(newFieldLook, 'w-24')}
              maxLength={foodItemLimits.unit}
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
            />
          </label>
          <label className={labelLook}>
            {say('foods.price')}
            <input
              inputMode="numeric"
              aria-invalid={priceWrong || undefined}
              className={cn(newFieldLook, 'w-32')}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
          </label>
        </div>
        <p className="-mt-2 text-n-xs text-n-muted">{say('foods.note')}</p>
        {(quantityWrong || priceWrong) && (
          <p role="alert" className="text-n-sm text-n-danger">
            {quantityWrong ? say('foods.bad-quantity') : say('foods.bad-price')}
          </p>
        )}
      </fieldset>
    </NewDialog>
  )
}

/** Asks before deleting a food; the meals keep what they recorded. */
function FoodItemDeleteDialog({
  food,
  onChange,
  onClose,
}: {
  food: FoodItem
  onChange: Change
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
