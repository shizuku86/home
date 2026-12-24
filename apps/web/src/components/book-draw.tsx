import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Dices, RefreshCw } from 'lucide-react'

import { encodeBookId } from '../../../shared/book-url-id'

import { formatAuthors } from '#/components/author-input'
import { ReadingStatusBadge } from '#/components/book-classification-inputs'
import { BookCover } from '#/components/book-cover'
import { Button } from '#/components/ui/button'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { pickRandom, pickSeveral } from '#/lib/book-list/reading-draw'
import { cn } from '#/lib/utils'
import type { ListedBook } from '#/lib/library-cache'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
const counts = [1, 3, 5] as const

interface Slot {
  book: ListedBook
  /** False while the covers are still spinning. */
  settled: boolean
}

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Draws a few books to choose between, like a slot machine: covers flick past
 * and each slot slows down and stops in turn. One slot can be drawn again
 * when its book does not suit the mood.
 */
export function BookDraw({ candidates }: { candidates: ListedBook[] }) {
  const [count, setCount] = useState<(typeof counts)[number]>(3)
  const [slots, setSlots] = useState<Slot[]>([])
  const timers = useRef<number[]>([])
  const spinning = slots.some((slot) => !slot.settled)

  const stopTimers = () => {
    for (const timer of timers.current) window.clearTimeout(timer)
    timers.current = []
  }
  useEffect(() => stopTimers, [])
  // Opening the panel draws at once. (A remount in development stops the
  // timers, so this simply runs again rather than being guarded.)
  useEffect(() => {
    drawAll()
  }, [])

  /** Spins the given slots and stops them on `finals`, one after another. */
  function spin(indexes: number[], finals: ListedBook[], current: Slot[]) {
    stopTimers()
    const next = [...current]
    indexes.forEach((index, order) => {
      next[index] = { book: finals[order], settled: false }
    })
    if (prefersReducedMotion() || candidates.length < 2) {
      setSlots(next.map((slot) => ({ ...slot, settled: true })))
      return
    }
    setSlots(next)
    indexes.forEach((index, order) => {
      const stopAt = 900 + order * 450
      let elapsed = 0
      let delay = 45
      const tick = () => {
        elapsed += delay
        if (elapsed >= stopAt) {
          setSlots((previous) =>
            previous.map((slot, i) =>
              i === index ? { book: finals[order], settled: true } : slot,
            ),
          )
          return
        }
        const shown = pickRandom(candidates)
        if (shown)
          setSlots((previous) =>
            previous.map((slot, i) =>
              i === index ? { book: shown, settled: false } : slot,
            ),
          )
        // Slows down towards the stop, like a reel losing speed.
        delay = Math.min(260, delay * 1.12)
        timers.current.push(window.setTimeout(tick, delay))
      }
      timers.current.push(window.setTimeout(tick, delay))
    })
  }

  function drawAll() {
    const finals = pickSeveral(candidates, count)
    spin(
      finals.map((_, index) => index),
      finals,
      [],
    )
  }

  function redrawOne(index: number) {
    const others = new Set(slots.map((slot) => slot.book.id))
    const book = pickRandom(candidates.filter((item) => !others.has(item.id)))
    if (book) spin([index], [book], slots)
  }

  if (candidates.length === 0)
    return (
      <p className="mt-2 text-sm text-muted-foreground">{say('book-draw.p')}</p>
    )

  return (
    <div className="mt-2">
      <p className="text-xs text-muted-foreground">
        {say('book-draw.p-2', { length: candidates.length })}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <SegmentedControl
          disabled={spinning}
          label={say('book-draw.label')}
          options={counts.map((value) => ({
            value: String(value),
            label: say('book-draw.label-2', { value }),
          }))}
          value={String(count)}
          onChange={(value) => setCount(Number(value) as typeof count)}
        />
        <Button disabled={spinning} onClick={drawAll}>
          <Dices className={cn(spinning && 'animate-spin')} />
          {slots.length ? say('book-draw.button') : say('book-draw.button-2')}
        </Button>
      </div>
      {slots.length > 0 && (
        <ol
          aria-busy={spinning}
          aria-label={say('book-draw.aria-label')}
          className={cn(
            'mt-4 grid gap-3',
            slots.length === 1
              ? 'max-w-40 grid-cols-1'
              : 'grid-cols-3 sm:grid-cols-5',
          )}
        >
          {slots.map((slot, index) => (
            <DrawSlot
              key={index}
              canRedraw={!spinning && candidates.length > slots.length}
              slot={slot}
              onRedraw={() => redrawOne(index)}
            />
          ))}
        </ol>
      )}
      <p aria-live="polite" className="sr-only">
        {slots.length > 0 && !spinning
          ? say('book-draw.p-3', {
              join: slots
                .map((slot) => slot.book.title)
                .join(say('author-input.join')),
            })
          : ''}
      </p>
    </div>
  )
}

function DrawSlot({
  slot,
  canRedraw,
  onRedraw,
}: {
  slot: Slot
  canRedraw: boolean
  onRedraw: () => void
}) {
  const { book, settled } = slot
  const cover = (
    <div
      className={cn(
        'aspect-[2/3] overflow-hidden rounded-md bg-muted shadow-sm ring-1 ring-black/5',
        settled
          ? 'ring-2 ring-primary/60 motion-safe:animate-[draw-pop_420ms_ease-out]'
          : 'blur-[1px] brightness-90',
      )}
    >
      <BookCover book={book} />
    </div>
  )
  return (
    <li className="min-w-0">
      {settled ? (
        <Link
          className="group block focus-visible:outline-none"
          data-testid="picked-book"
          to="/old/library/$bookId"
          params={{ bookId: encodeBookId(book.id) }}
        >
          {cover}
          <span className="mt-2 line-clamp-2 text-xs font-semibold leading-snug group-hover:underline group-focus-visible:underline">
            {book.title}
          </span>
        </Link>
      ) : (
        <div aria-hidden="true">
          {cover}
          <span className="mt-2 block text-xs text-muted-foreground">…</span>
        </div>
      )}
      {settled && (
        <>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {formatAuthors(book.authors)}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {book.readingStatus && (
              <ReadingStatusBadge status={book.readingStatus} />
            )}
            {canRedraw && (
              <Button
                aria-label={say('book-draw.aria-label-2', {
                  title: book.title,
                })}
                className="size-7"
                size="icon"
                variant="ghost"
                onClick={onRedraw}
              >
                <RefreshCw className="size-3.5" />
              </Button>
            )}
          </div>
        </>
      )}
    </li>
  )
}
