import { checkIdOf, labelOf } from '../day-checks/check-labels'
import { checkListOf } from '../day-checks/check-list'
import type { Chore } from './cleaning-types'

/** The most chores the list has. */
export const MOST_CHORES = 30

/** The chores until the user changes them. */
export const defaultChores: readonly Chore[] = [
  { id: 'vacuum', label: '掃除機をかける' },
  { id: 'air', label: '窓を開けて換気する' },
  { id: 'wash', label: '洗濯機を回す' },
  { id: 'hang', label: '洗濯物を干す' },
  { id: 'fold', label: '洗濯物を畳む' },
  { id: 'toilet', label: 'トイレを掃除する' },
  { id: 'bath', label: '風呂を掃除する' },
  { id: 'kitchen', label: 'キッチンを掃除する' },
  { id: 'sink', label: '洗面台を掃除する' },
  { id: 'desk', label: '机を拭く' },
  { id: 'bed', label: '布団を整える' },
  { id: 'trash', label: 'ゴミを出す' },
]

function choreOf(value: unknown): Chore | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const given = value as Partial<Record<keyof Chore, unknown>>
  const id = checkIdOf(given.id)
  const label = labelOf(given.label)
  return id !== undefined && label ? { id, label } : undefined
}

/** Chores that can be kept: 1 to 30, IDs not repeated; undefined otherwise. */
export const choresOf = (value: unknown) =>
  checkListOf(value, MOST_CHORES, choreOf)
