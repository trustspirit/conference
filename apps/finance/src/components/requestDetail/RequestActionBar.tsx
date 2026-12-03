import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, IconButton, Menu } from 'trust-ui-react'
import type { RequestPermissions } from './requestPermissions'
import type { DecisionDialog } from './useRequestDecisions'

interface Props {
  permissions: RequestPermissions
  summary: string
  reviewPending: boolean
  onReview: () => void
  onApprove: () => void
  onReject: () => void
  onOpen: (dialog: DecisionDialog) => void
}

const dangerOutline = { '--tui-ink': 'var(--finance-danger)' } as CSSProperties

function MoreIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="3" cy="8" r="1.4" />
      <circle cx="8" cy="8" r="1.4" />
      <circle cx="13" cy="8" r="1.4" />
    </svg>
  )
}

/**
 * One primary action for the step the request is on, rejection beside it, and the rare
 * administrative actions folded into a menu so they cannot be hit by accident.
 */
export default function RequestActionBar({
  permissions,
  summary,
  reviewPending,
  onReview,
  onApprove,
  onReject,
  onOpen
}: Props) {
  const { t } = useTranslation()
  const { canReview, canApprove, canReject, canForceReject, canRollback, canDelete, canSplit } =
    permissions
  const hasStepAction = canReview || canApprove || canReject
  const hasMenu = canSplit || canRollback || canForceReject || canDelete
  if (!hasStepAction && !hasMenu) return null

  return (
    <div
      className={`${
        hasStepAction ? 'sticky top-14 z-20' : ''
      } -mx-4 mb-6 flex items-center gap-2 border-y border-finance-border bg-white px-4 py-2 sm:-mx-6 sm:px-6`}
    >
      <p className="min-w-0 flex-1 truncate text-sm text-finance-body">{summary}</p>
      {hasMenu && (
        <Menu>
          <Menu.Trigger>
            <IconButton shape="pill" label={t('common.more')} variant="ghost" icon={<MoreIcon />} />
          </Menu.Trigger>
          <Menu.Content align="end">
            {canSplit && (
              <Menu.Item onClick={() => onOpen('split')}>
                {t('corporateCardSplit.action')}
              </Menu.Item>
            )}
            {canRollback && (
              <Menu.Item onClick={() => onOpen('rollback')}>{t('admin.rollbackTitle')}</Menu.Item>
            )}
            {(canForceReject || canDelete) && (canSplit || canRollback) && <Menu.Divider />}
            {canForceReject && (
              <Menu.Item danger onClick={() => onOpen('forceReject')}>
                {t('approval.forceReject')}
              </Menu.Item>
            )}
            {canDelete && (
              <Menu.Item danger onClick={() => onOpen('delete')}>
                {t('admin.deleteTitle')}
              </Menu.Item>
            )}
          </Menu.Content>
        </Menu>
      )}
      {canReject && (
        <Button shape="pill" variant="outline" style={dangerOutline} onClick={onReject}>
          {t('approval.reject')}
        </Button>
      )}
      {canReview && (
        <Button shape="pill" variant="primary" onClick={onReview} loading={reviewPending}>
          {t('approval.review')}
        </Button>
      )}
      {canApprove && (
        <Button shape="pill" variant="primary" onClick={onApprove}>
          {t('approval.approve')}
        </Button>
      )}
    </div>
  )
}
