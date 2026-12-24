import { createContext, use } from 'react'

/**
 * The right column where it is not shown beside the page (narrower than
 * Tailwind's `lg`): something pressed in the middle opens it, slid in
 * from the right, as a book pressed in the library shows its details.
 * Where the column stands, opening it does nothing: it is already there.
 */
export interface NewRightPanel {
  open: () => void
}

export const NewRightPanelContext = createContext<NewRightPanel>({
  open: () => undefined,
})

export const useNewRightPanel = () => use(NewRightPanelContext)
