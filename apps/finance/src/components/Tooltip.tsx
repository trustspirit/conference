import { Tooltip as TuiTooltip } from 'trust-ui-react'

interface Props {
  text: string
  className?: string
  maxWidth?: string
}

/**
 * One-line truncated text that reveals the full text on hover, focus or tap.
 * Below `sm` the full text is shown inline instead, since table cells stack there.
 */
export default function Tooltip({ text, className = '', maxWidth = '160px' }: Props) {
  return (
    <span className={`relative inline-block ${className}`} style={{ maxWidth }}>
      <span className="block whitespace-pre-wrap text-xs sm:hidden">{text}</span>
      <TuiTooltip
        content={<span className="whitespace-pre-wrap">{text}</span>}
        maxWidth={280}
        mobileVariant="tap"
      >
        <span tabIndex={0} className="hidden cursor-default truncate sm:block">
          {text}
        </span>
      </TuiTooltip>
    </span>
  )
}
