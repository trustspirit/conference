import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Button } from 'trust-ui-react'
import TextLink from './TextLink'
import { cn } from '../lib/cn'

type ActionItem = {
  label: string
  to?: string
  onClick?: () => void
  /** 'link' is for actions that only take the user to another page. */
  variant?: 'primary' | 'outline' | 'ghost' | 'link'
  disabled?: boolean
  loading?: boolean
}

interface Props {
  title: string
  description?: string
  backTo?: string
  action?: ActionItem
  actions?: ActionItem[]
}

function ActionButton({ action }: { action: ActionItem }) {
  const navigate = useNavigate()
  const { to, onClick } = action
  if (action.variant === 'link') {
    return (
      <TextLink to={to} onClick={onClick} className="whitespace-nowrap">
        {action.label}
      </TextLink>
    )
  }
  return (
    <Button
      variant={action.variant ?? 'primary'}
      size="sm"
      shape="pill"
      className="whitespace-nowrap px-4"
      disabled={action.disabled}
      loading={action.loading}
      onClick={to ? () => navigate(to) : onClick}
    >
      {action.label}
    </Button>
  )
}

export default function PageHeader({ title, description, backTo, action, actions }: Props) {
  const { t } = useTranslation()
  const allActions = actions ?? (action ? [action] : [])

  return (
    <div className="mb-6">
      {backTo && (
        <TextLink to={backTo} back className="mb-2">
          {t('common.back')}
        </TextLink>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="finance-page-title">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-finance-muted">{description}</p>}
        </div>
        {allActions.length > 0 && (
          <div
            className={cn(
              'flex flex-wrap items-center gap-y-2',
              allActions.every((a) => a.variant === 'link') ? 'gap-x-4' : 'gap-x-2'
            )}
          >
            {allActions.map((a, i) => (
              <ActionButton key={i} action={a} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
