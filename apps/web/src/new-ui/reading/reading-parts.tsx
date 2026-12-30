import { Link } from '@tanstack/react-router'
import { BookOpen } from 'lucide-react'

import { SpanCard } from '../span/span-card'
import { SpanPage } from '../span/span-page'
import { SpanRow } from '../span/span-row'
import { useReadings } from './use-readings'

import { textOf } from '#/lib/text/text'
import readingText from '#/text/reading.gen'

const say = textOf(readingText)

export const ReadingCard = () => <SpanCard spans={useReadings()} />

export const ReadingPage = () => <SpanPage spans={useReadings()} />

export function ReadingRow() {
  return (
    <SpanRow spans={useReadings()} icon={BookOpen}>
      <Link
        to="/life/reading"
        className="mt-3 inline-block text-n-sm text-n-accent hover:underline"
      >
        {say('other-days')}
      </Link>
    </SpanRow>
  )
}
