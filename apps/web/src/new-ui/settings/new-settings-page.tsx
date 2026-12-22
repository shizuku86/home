import { cn } from '#/lib/utils'
import { NewFrame } from '../new-frame'
import { newSettingsItems } from './new-settings-items'
import type { NewSettingsItemName } from './new-settings-items'
import { NewSettingsList } from './new-settings-list'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/**
 * The settings, as Twitter's: the list in the middle and the item open on
 * the right. Narrower, the middle shows the item open (← back to the list)
 * or else the list.
 */
export function NewSettingsPage({ open }: { open?: NewSettingsItemName }) {
  const item = newSettingsItems.find(({ name }) => name === open)
  const title = say('title')
  return (
    <NewFrame
      split
      back={item ? '/new/settings' : undefined}
      title={
        item ? (
          <>
            <span className="lg:hidden">{say(item.name)}</span>
            <span className="hidden lg:inline">{title}</span>
          </>
        ) : (
          title
        )
      }
      aside={
        item ? (
          <section aria-labelledby="settings-open">
            <h2
              id="settings-open"
              className="sticky top-0 z-10 flex h-14 items-center border-b border-n-line bg-n-bg/90 px-4 text-n-xl font-bold backdrop-blur"
            >
              {say(item.name)}
            </h2>
            <item.Detail />
          </section>
        ) : (
          <p className="px-8 py-12 text-center leading-[1.8] text-n-muted">
            {say('choose')}
          </p>
        )
      }
    >
      <div className={cn(item && 'hidden lg:block')}>
        <NewSettingsList open={open} />
      </div>
      {item && (
        <div className="lg:hidden">
          <item.Detail />
        </div>
      )}
    </NewFrame>
  )
}
