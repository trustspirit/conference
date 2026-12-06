import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox } from 'trust-ui-react'
import ConfirmDialog from '../../ConfirmDialog'
import TextLink from '../../TextLink'

interface Props {
  listHref: string
  showBankBookToggle: boolean
  includeBankBooks: boolean
  onIncludeBankBooksChange: (next: boolean) => void
  exporting: boolean
  onExportPdf: () => void
  canRevert: boolean
  reverting: boolean
  onRevert: () => Promise<void>
}

export default function ReportToolbar({
  listHref,
  showBankBookToggle,
  includeBankBooks,
  onIncludeBankBooksChange,
  exporting,
  onExportPdf,
  canRevert,
  reverting,
  onRevert
}: Props) {
  const { t } = useTranslation()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const confirmRevert = async () => {
    await onRevert()
    setConfirmOpen(false)
  }

  return (
    <div className="mb-4 flex flex-col gap-3 print:hidden sm:sticky sm:top-14 sm:z-20 sm:flex-row sm:items-center sm:justify-between sm:bg-[var(--finance-bg)] sm:py-3">
      <TextLink to={listHref} back>
        {t('settlement.backToList')}
      </TextLink>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {showBankBookToggle && (
          <Checkbox
            checked={includeBankBooks}
            onChange={(e) => onIncludeBankBooksChange(e.target.checked)}
            label={t('settlement.includeBankBooks')}
          />
        )}
        <Button variant="primary" size="sm" shape="pill" onClick={onExportPdf} loading={exporting}>
          {t('settlement.exportPdf')}
        </Button>
        {canRevert && (
          <div className="sm:border-l sm:border-finance-border sm:pl-3">
            <Button
              variant="outline"
              size="sm"
              shape="pill"
              className="finance-danger-outline"
              onClick={() => setConfirmOpen(true)}
              loading={reverting}
            >
              {t('settlement.revert')}
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('settlement.revert')}
        confirmLabel={t('settlement.revert')}
        tone="danger"
        onConfirm={confirmRevert}
        isPending={reverting}
      >
        {t('settlement.revertConfirm')}
      </ConfirmDialog>
    </div>
  )
}
