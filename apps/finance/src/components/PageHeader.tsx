import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Button } from 'trust-ui-react'
import TextLink from './TextLink'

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
  backLabel?: string
  action?: ActionItem
  actions?: ActionItem[]
}

function ActionButton({ action }: { action: ActionItem }) {
  const navigate = useNavigate()
  const { to, onClick } = action
  if (action.variant === 'link') {
    return (
      <TextLink to={to} onClick={onClick}>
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

export default function PageHeader({
  title,
  description,
  backTo,
  backLabel,
  action,
  actions
}: Props) {
  const { t } = useTranslation()
  const allActions = actions ?? (action ? [action] : [])

  return (
    <div className="mb-6">
      {backTo && (
        <TextLink to={backTo} back className="mb-2">
          {backLabel || t('common.back')}
        </TextLink>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="finance-page-title">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-finance-muted">{description}</p>}
        </div>
        {allActions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {allActions.map((a, i) => (
              <ActionButton key={i} action={a} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
