import { Link } from '@tanstack/react-router'
import { ChevronRight, MessageCircleQuestionMark } from 'lucide-react'

import { cn } from '#/lib/utils'
import { useConsultStatus } from './use-consult-status'

import { textOf } from '#/lib/text/text'
import consultText from '#/text/consult.gen'

const say = textOf(consultText)

/** The way from 生活 to AI に相談; not there until an AI is set up. */
export function ConsultLink({ className }: { className?: string }) {
  const { status } = useConsultStatus()
  if (!status || status === 'failed' || !status.services.length) return null
  return (
    <Link
      to="/life/consult"
      className={cn(
        'flex items-center gap-3 rounded-2xl border border-n-line px-4 py-3 hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent',
        className,
      )}
    >
      <MessageCircleQuestionMark
        aria-hidden="true"
        className="size-5 text-n-muted"
      />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{say('title')}</span>
        <span className="block text-n-xs text-n-muted">{say('about')}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 text-n-muted" />
    </Link>
  )
}
