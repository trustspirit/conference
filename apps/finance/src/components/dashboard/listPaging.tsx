import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'

/** Page size for the overall-budget item list (overview tab). */
export const DASHBOARD_PAGE_SIZE = 15

/** Page size for the ops-budget item picker (추가할 아이템). */
export const OPS_BUDGET_PICKER_PAGE_SIZE = 15

/** Page size for the ops-budget included list (포함된 아이템). */
export const OPS_BUDGET_INCLUDED_PAGE_SIZE = 10

interface LoadMoreButtonProps {
  remaining: number
  onClick: () => void
}

export function LoadMoreButton({ remaining, onClick }: LoadMoreButtonProps) {
  const { t } = useTranslation()
  return (
    <div className="pt-3 flex justify-center">
      <Button variant="outline" size="sm" onClick={onClick}>
        {t('common.loadMore')} ({remaining})
      </Button>
    </div>
  )
}
