import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Button, IconButton, Menu } from 'trust-ui-react'
import type { RequestPermissions } from './requestPermissions'
import type { DecisionDialog } from './useRequestDecisions'
import { MoreIcon } from '../Icons'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import DecisionBar from '../DecisionBar'
import { cn } from '../../lib/cn'

interface Props {
  permissions: RequestPermissions
  payee: string
  amount: string
  onReview: () => void
  onApprove: () => void
  onReject: () => void
  onOpen: (dialog: DecisionDialog) => void
}

/**
 * One primary action for the step the request is on, rejection beside it, and the rare
 * administrative actions folded into a menu so they cannot be hit by accident. On phones
 * a step action sits in the bottom DecisionBar, like the request form's submit; it is
 * portaled out of the sliding panel, whose translate would carry the fixed bar with it.
 */
export default function RequestActionBar({
  permissions,
  payee,
  amount,
  onReview,
  onApprove,
  onReject,
  onOpen
}: Props) {
  const { t } = useTranslation()
  const isWide = useMediaQuery('(min-width: 640px)')
  const { canReview, canApprove, canReject, canForceReject, canRollback, canDelete, canSplit } =
    permissions
  const hasStepAction = canReview || canApprove || canReject
  const hasMenu = canSplit || canRollback || canForceReject || canDelete
  if (!hasStepAction && !hasMenu) return null

  const actions = (
    <>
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
        <Button
          shape="pill"
          variant="outline"
          className="finance-danger-outline"
          onClick={onReject}
        >
          {t('approval.reject')}
        </Button>
      )}
      {canReview && (
        <Button shape="pill" variant="primary" onClick={onReview}>
          {t('approval.review')}
        </Button>
      )}
      {canApprove && (
        <Button shape="pill" variant="primary" onClick={onApprove}>
          {t('approval.approve')}
        </Button>
      )}
    </>
  )

  if (hasStepAction && !isWide) {
    return createPortal(
      <DecisionBar leading={<p className="truncate tabular-nums">{amount}</p>}>
        {actions}
      </DecisionBar>,
      document.body
    )
  }

  return (
    <div
      className={cn(
        hasStepAction && 'sticky top-14 z-20',
        '-mx-4 mb-6 flex items-center gap-2 border-y border-finance-border bg-white px-4 py-2 sm:-mx-6 sm:px-6'
      )}
    >
      <p className="min-w-0 flex-1 truncate text-sm text-finance-body">{`${payee} · ${amount}`}</p>
      {actions}
    </div>
  )
}
