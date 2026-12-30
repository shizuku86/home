import { Link } from '@tanstack/react-router'
import { Footprints } from 'lucide-react'

import { SpanCard } from '../span/span-card'
import { SpanPage } from '../span/span-page'
import { SpanRow } from '../span/span-row'
import { useWalks } from './use-walks'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

export const WalkCard = () => <SpanCard spans={useWalks()} />

export const WalkPage = () => <SpanPage spans={useWalks()} />

export function WalkRow() {
  return (
    <SpanRow spans={useWalks()} icon={Footprints}>
      <Link
        to="/life/walk"
        className="mt-3 inline-block text-n-sm text-n-accent hover:underline"
      >
        {say('other-days')}
      </Link>
    </SpanRow>
  )
}
