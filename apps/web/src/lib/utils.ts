import { clsx } from 'clsx'
import type { ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// The new UI's text sizes (new-ui.css, `text-n-xl` and so on) are sizes,
// not colours: told so, a size and a colour never cancel each other.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'n-xs',
        'n-sm',
        'n-body',
        'n-lg',
        'n-xl',
        'n-2xl',
        'n-3xl',
        'n-display',
      ],
    },
  },
})

export function cn(...inputs: Array<ClassValue>) {
  return twMerge(clsx(inputs))
}
