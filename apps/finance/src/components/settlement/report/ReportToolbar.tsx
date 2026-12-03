import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, Dialog } from 'trust-ui-react'

interface Props {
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
    <div className="mb-4 flex flex-col gap-3 print:hidden sm:flex-row sm:items-center sm:justify-between">
      <Link to="/admin/settlements" className="text-sm text-finance-primary hover:underline">
        {t('settlement.backToList')}
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {showBankBookToggle && (
          <Checkbox
            checked={includeBankBooks}
            onChange={(e) => onIncludeBankBooksChange(e.target.checked)}
            label={t('settlement.includeBankBooks')}
          />
        )}
        <Button variant="primary" size="sm" onClick={onExportPdf} loading={exporting}>
          {t('settlement.exportPdf')}
        </Button>
        {canRevert && (
          <div className="sm:border-l sm:border-finance-border sm:pl-3">
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmOpen(true)}
              loading={reverting}
            >
              {t('settlement.revert')}
            </Button>
          </div>
        )}
      </div>

      <Dialog open={confirmOpen} onClose={() => !reverting && setConfirmOpen(false)} size="sm">
        <Dialog.Title onClose={() => !reverting && setConfirmOpen(false)}>
          {t('common.confirm')}
        </Dialog.Title>
        <Dialog.Content>
          <p className="whitespace-pre-line">{t('settlement.revertConfirm')}</p>
        </Dialog.Content>
        <Dialog.Actions>
          <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={reverting}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={confirmRevert} loading={reverting}>
            {t('settlement.revert')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </div>
  )
}
