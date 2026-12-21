import { checkIdOf, labelOf } from '../day-checks/check-labels'
import { checkListOf } from '../day-checks/check-list'
import type { Chore } from './cleaning-types'

import { textOf } from '../text/text'
import cleaningText from '../../text/cleaning.gen'

const say = textOf(cleaningText)
/** The most chores the list has. */
export const MOST_CHORES = 30

/** The chores until the user changes them. */
export const defaultChores: readonly Chore[] = [
  {
    id: 'vacuum',
    get label() {
      return say('cleaning-chores.label')
    },
  },
  {
    id: 'air',
    get label() {
      return say('cleaning-chores.label-2')
    },
  },
  {
    id: 'wash',
    get label() {
      return say('cleaning-chores.label-3')
    },
  },
  {
    id: 'hang',
    get label() {
      return say('cleaning-chores.label-4')
    },
  },
  {
    id: 'fold',
    get label() {
      return say('cleaning-chores.label-5')
    },
  },
  {
    id: 'toilet',
    get label() {
      return say('cleaning-chores.label-6')
    },
  },
  {
    id: 'bath',
    get label() {
      return say('cleaning-chores.label-7')
    },
  },
  {
    id: 'kitchen',
    get label() {
      return say('cleaning-chores.label-8')
    },
  },
  {
    id: 'sink',
    get label() {
      return say('cleaning-chores.label-9')
    },
  },
  {
    id: 'desk',
    get label() {
      return say('cleaning-chores.label-10')
    },
  },
  {
    id: 'bed',
    get label() {
      return say('cleaning-chores.label-11')
    },
  },
  {
    id: 'trash',
    get label() {
      return say('cleaning-chores.label-12')
    },
  },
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
