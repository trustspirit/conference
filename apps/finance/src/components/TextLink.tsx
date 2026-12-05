import { Link } from 'react-router-dom'
import { cn } from '../lib/cn'

function Chevron({ back }: { back?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={cn('h-3.5 w-3.5 shrink-0', back && 'rotate-180')}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  )
}

interface Props {
  to?: string
  onClick?: () => void
  back?: boolean
  className?: string
  children: React.ReactNode
}

export default function TextLink({ to, onClick, back, className, children }: Props) {
  const classes = cn('finance-text-link text-sm', className)
  const content = back ? (
    <>
      <Chevron back />
      {children}
    </>
  ) : (
    <>
      {children}
      <Chevron />
    </>
  )
  if (to) {
    return (
      <Link to={to} onClick={onClick} className={classes}>
        {content}
      </Link>
    )
  }
  return (
    <button type="button" onClick={onClick} className={classes}>
      {content}
    </button>
  )
}
