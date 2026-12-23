import { createFileRoute, redirect } from '@tanstack/react-router'

import { utilityOf } from '#/new-ui/utilities/utilities'
import { UtilitiesPage } from '#/new-ui/utilities/utilities-page'

import { textOf } from '#/lib/text/text'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)

export const Route = createFileRoute('/new_/utilities_/$tool')({
  // A tool there is not: the list.
  beforeLoad: ({ params }) => {
    if (!utilityOf(params.tool)) throw redirect({ to: '/new/utilities' })
  },
  head: ({ params }) => ({
    meta: [{ title: say(utilityOf(params.tool)?.name ?? 'title') }],
  }),
  component: Utility,
})

function Utility() {
  return <UtilitiesPage open={utilityOf(Route.useParams().tool)} />
}
