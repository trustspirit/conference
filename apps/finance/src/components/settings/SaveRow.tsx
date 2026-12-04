import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import DecisionBar, { DecisionBarSpacer } from '../DecisionBar'

/** A settings form's save button; on phones, unsaved changes move it into the DecisionBar. */
export default function SaveRow({ dirty, children }: { dirty: boolean; children: ReactNode }) {
  const { t } = useTranslation()
  const isWide = useMediaQuery('(min-width: 640px)')
  const badge = dirty && (
    <span className="text-xs text-finance-warning">{t('settings.unsavedBadge')}</span>
  )
  if (dirty && !isWide)
    return (
      <>
        <DecisionBar leading={badge}>{children}</DecisionBar>
        <DecisionBarSpacer />
      </>
    )
  return (
    <div className="flex items-center justify-end gap-3 border-t border-finance-border-soft pt-4">
      {badge}
      {children}
    </div>
  )
}
