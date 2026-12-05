import type { CSSProperties } from 'react'
import { Tooltip as TuiTooltip } from 'trust-ui-react'
import { cn } from '../lib/cn'

interface Props {
  text: string
  className?: string
  maxWidth?: string
}

/**
 * One-line truncated text that reveals the full text on hover, focus or tap.
 * Below `lg`, where the admin list shows cards, the full text uses the card width instead.
 */
export default function Tooltip({ text, className, maxWidth = '160px' }: Props) {
  return (
    <span
      className={cn('relative inline-block lg:max-w-[var(--tip-max)]', className)}
      style={{ '--tip-max': maxWidth } as CSSProperties}
    >
      <span className="block whitespace-pre-wrap text-xs lg:hidden">{text}</span>
      <TuiTooltip
        content={<span className="whitespace-pre-wrap">{text}</span>}
        maxWidth={280}
        mobileVariant="tap"
      >
        <span tabIndex={0} className="hidden cursor-default truncate lg:block">
          {text}
        </span>
      </TuiTooltip>
    </span>
  )
}
