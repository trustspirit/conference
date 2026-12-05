import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      color: [
        {
          finance: [
            'primary',
            'primary-surface',
            'primary-subtle',
            'accent',
            'seal',
            'panel',
            'surface',
            'muted-surface',
            'border',
            'border-soft',
            'border-hover',
            'muted',
            'text',
            'text-secondary',
            'body',
            'neutral',
            'neutral-subtle',
            'placeholder',
            'warning',
            'warning-bg',
            'warning-border',
            'danger',
            'danger-bg',
            'danger-border',
            'success-bg',
            'success-border',
            'selected-ring'
          ]
        }
      ]
    }
  }
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
