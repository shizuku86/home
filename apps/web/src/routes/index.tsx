import { createFileRoute } from '@tanstack/react-router'

import { GumCard } from '#/new-ui/gum/gum-card'
import { NewClock } from '#/new-ui/home/new-clock'
import { HomeCompose } from '#/new-ui/monologue/monologue-pages'
import { NewButton } from '#/new-ui/new-button'
import { NewFrame } from '#/new-ui/new-frame'
import { NewSection } from '#/new-ui/new-section'
import { ReadingCard } from '#/new-ui/reading/reading-parts'
import { WalkCard } from '#/new-ui/walk/walk-parts'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

export const Route = createFileRoute('/')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: NewHome,
})

/**
 * 新しいホーム（試作, docs/new-ui.md）: the new UI is built up here from
 * nothing, apart from the current pages, until it replaces them at once.
 * For now it has writing a ひとりごと at the top, as Twitter's, and the
 * samples the look is decided on.
 */
function NewHome() {
  return (
    <NewFrame
      title={say('heading')}
      side={
        <>
          <NewClock />
          <GumCard />
          <WalkCard />
          <ReadingCard />
        </>
      }
    >
      <HomeCompose />
      <div className="px-4">
        <p className="border-b border-n-line py-4 leading-[1.8] text-n-muted">
          {say('lead')}
        </p>
        <h2 className="pt-8 text-n-sm font-bold text-n-muted">
          {say('samples')}
        </h2>
        <NewSection heading={say('type.heading')}>
          <p className="text-n-2xl leading-snug font-bold">
            {say('type.large')}
          </p>
          <p className="mt-3 text-n-lg font-bold">{say('type.medium')}</p>
          <p className="mt-3 leading-[1.8]">{say('type.body')}</p>
          <p className="mt-2 text-n-xs text-n-muted">{say('type.note')}</p>
        </NewSection>
        <NewSection heading={say('colors.heading')}>
          <ul className="flex flex-wrap gap-4">
            {(
              [
                ['bg-n-ink', 'colors.ink'],
                ['bg-n-muted', 'colors.muted'],
                ['bg-n-line', 'colors.line'],
                ['bg-n-surface', 'colors.surface'],
                ['bg-n-accent', 'colors.accent'],
              ] as const
            ).map(([color, name]) => (
              <li key={name} className="flex flex-col items-center gap-1.5">
                <span
                  className={`size-12 rounded-full border border-n-line ${color}`}
                />
                <span className="text-n-xs text-n-muted">{say(name)}</span>
              </li>
            ))}
          </ul>
        </NewSection>
        <NewSection heading={say('buttons.heading')}>
          <div className="flex flex-wrap gap-3">
            <NewButton>{say('buttons.primary')}</NewButton>
            <NewButton look="secondary">{say('buttons.secondary')}</NewButton>
          </div>
        </NewSection>
        <NewSection heading={say('list.heading')}>
          <ul className="-mx-4 border-y border-n-line">
            {(
              [
                ['list.sleep', 'list.sleep-value'],
                ['list.weight', 'list.weight-value'],
                ['list.books', 'list.books-value'],
              ] as const
            ).map(([name, value]) => (
              <li
                key={name}
                className="flex items-center justify-between border-b border-n-line px-4 py-3.5 last:border-b-0 hover:bg-n-surface"
              >
                <span>{say(name)}</span>
                <span className="font-bold">{say(value)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-n-xs text-n-muted">{say('list.note')}</p>
        </NewSection>
      </div>
    </NewFrame>
  )
}
