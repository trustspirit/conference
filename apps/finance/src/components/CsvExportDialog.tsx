import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog, Button, Radio, Checkbox } from 'trust-ui-react'

interface Props {
  open: boolean
  onClose: () => void
  defaultColumns: readonly string[]
  optionalColumns: readonly string[]
  getColumnLabel: (key: string) => string
  onExport: (selectedOptionals: Set<string>) => void
  isExporting: boolean
  exportMode?: 'byRequest' | 'byBudgetCode'
  onExportModeChange?: (mode: 'byRequest' | 'byBudgetCode') => void
}

export default function CsvExportDialog({
  open,
  onClose,
  defaultColumns,
  optionalColumns,
  getColumnLabel,
  onExport,
  isExporting,
  exportMode,
  onExportModeChange
}: Props) {
  const { t } = useTranslation()
  const [selectedOptionals, setSelectedOptionals] = useState<Set<string>>(new Set())

  const toggleOptional = (key: string) => {
    setSelectedOptionals((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const close = () => {
    if (!isExporting) onClose()
  }

  return (
    <Dialog open={open} onClose={close} size="sm">
      <Dialog.Title onClose={close}>{t('common.exportColumns')}</Dialog.Title>
      <Dialog.Content>
        {exportMode !== undefined && onExportModeChange && (
          <div className="mb-4">
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {(['byRequest', 'byBudgetCode'] as const).map((mode) => (
                <Radio
                  key={mode}
                  name="exportMode"
                  value={mode}
                  checked={exportMode === mode}
                  onChange={() => onExportModeChange(mode)}
                  label={t(`common.export${mode.charAt(0).toUpperCase() + mode.slice(1)}`)}
                />
              ))}
            </div>
          </div>
        )}
        <div className="mb-4">
          <p className="mb-2 text-xs font-medium text-finance-muted">
            {t('common.defaultColumns')}
          </p>
          <p className="text-sm text-finance-text">
            {defaultColumns.map(getColumnLabel).join(' · ')}
          </p>
        </div>
        {optionalColumns.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-finance-muted">
              {t('common.optionalColumns')}
            </legend>
            <div className="grid grid-cols-1 gap-x-4 gap-y-2 min-[400px]:grid-cols-2">
              {optionalColumns.map((key) => (
                <Checkbox
                  key={key}
                  checked={selectedOptionals.has(key)}
                  onChange={() => toggleOptional(key)}
                  label={getColumnLabel(key)}
                />
              ))}
            </div>
          </fieldset>
        )}
      </Dialog.Content>
      <Dialog.Actions>
        <Button variant="outline" onClick={close} disabled={isExporting}>
          {t('common.cancel')}
        </Button>
        <Button variant="primary" onClick={() => onExport(selectedOptionals)} loading={isExporting}>
          {t('common.exportCsv')}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
