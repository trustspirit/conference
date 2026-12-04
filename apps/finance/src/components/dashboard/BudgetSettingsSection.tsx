import { Button, TextField, useToast } from 'trust-ui-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { UNIQUE_BUDGET_CODES } from '../../constants/budgetCodes'
import { useUpdateProject } from '../../hooks/queries/useProjects'
import { useProjectRole } from '../../hooks/useProjectRole'
import FinanceTable from '../table/FinanceTable'
import { krw } from './moneyFormat'
import ConfirmActionDialog, { type ConfirmAction } from '../settings/ConfirmActionDialog'

interface BudgetConfig {
  totalBudget: number
  byCode: Record<number, number>
}

type SettingField = 'budget' | 'docNo' | 'rate'

function SettingPanel({
  title,
  editing,
  dirty,
  canEdit = true,
  saving,
  onEdit,
  onCancel,
  onSave,
  children
}: {
  title: string
  editing: boolean
  dirty: boolean
  canEdit?: boolean
  saving: boolean
  onEdit: () => void
  onCancel: () => void
  onSave: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [discard, setDiscard] = useState<ConfirmAction | null>(null)
  return (
    <>
      <form
        className="finance-panel mt-6 rounded-lg p-4 first:mt-0 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault()
          if (editing) onSave()
        }}
        onKeyDown={(e) => {
          if (!editing || e.key !== 'Escape') return
          if (!dirty) return onCancel()
          setDiscard({
            title: t('dashboard.discardTitle'),
            message: t('dashboard.discardMessage'),
            confirmLabel: t('dashboard.discardTitle'),
            tone: 'danger',
            run: async () => onCancel()
          })
        }}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-finance-primary">{title}</h3>
          {canEdit &&
            (editing ? (
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" variant="primary" size="sm" loading={saving}>
                  {t('common.save')}
                </Button>
              </div>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
                {t('common.edit')}
              </Button>
            ))}
        </div>
        {children}
      </form>
      <ConfirmActionDialog action={discard} onClose={() => setDiscard(null)} />
    </>
  )
}

function parseWholeNumber(raw: string): number {
  return parseInt(raw) || 0
}

export default function BudgetSettingsSection({
  project
}: {
  project: { id: string; budgetConfig: BudgetConfig; documentNo: string; usdToKrwRate?: number }
}) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const updateProject = useUpdateProject()
  const canEditRate = useProjectRole() === 'admin'
  const budget = project.budgetConfig ?? { totalBudget: 0, byCode: {} }
  const docNo = project.documentNo ?? ''
  const usdToKrwRate = project.usdToKrwRate ?? 0

  const [editing, setEditing] = useState<Record<SettingField, boolean>>({
    budget: false,
    docNo: false,
    rate: false
  })
  const [saving, setSaving] = useState<SettingField | null>(null)
  const [tempBudget, setTempBudget] = useState<BudgetConfig>(budget)
  const [tempDocNo, setTempDocNo] = useState(docNo)
  const [tempRate, setTempRate] = useState<number>(usdToKrwRate)

  const setFieldEditing = (field: SettingField, value: boolean) =>
    setEditing((prev) => ({ ...prev, [field]: value }))

  const save = (field: SettingField, data: Record<string, unknown>) => {
    setSaving(field)
    updateProject.mutate(
      { projectId: project.id, data },
      {
        onSuccess: () => {
          setFieldEditing(field, false)
          setSaving(null)
          toast({ variant: 'success', message: t('common.saved') })
        },
        onError: () => {
          setSaving(null)
          toast({ variant: 'danger', message: t('common.saveError') })
        }
      }
    )
  }

  const shownBudget = editing.budget ? tempBudget : budget
  const codeTotal = Object.values(shownBudget.byCode).reduce((s, v) => s + (v || 0), 0)
  const diff = codeTotal - shownBudget.totalBudget
  const hasTotal = shownBudget.totalBudget > 0

  return (
    <div>
      <SettingPanel
        title={t('dashboard.budgetSettings')}
        editing={editing.budget}
        dirty={JSON.stringify(tempBudget) !== JSON.stringify(budget)}
        saving={saving === 'budget'}
        onEdit={() => {
          setTempBudget(budget)
          setFieldEditing('budget', true)
        }}
        onCancel={() => setFieldEditing('budget', false)}
        onSave={() => save('budget', { budgetConfig: tempBudget })}
      >
        <div className="mb-4">
          {editing.budget ? (
            <TextField
              size="sm"
              type="number"
              inputMode="numeric"
              label={t('dashboard.totalBudget')}
              value={tempBudget.totalBudget || ''}
              onChange={(e) =>
                setTempBudget({ ...tempBudget, totalBudget: parseWholeNumber(e.target.value) })
              }
              className="w-full sm:w-48"
              placeholder="0"
            />
          ) : (
            <>
              <p className="mb-1 text-sm text-finance-muted">{t('dashboard.totalBudget')}</p>
              <p className="text-sm font-medium tabular-nums">{krw(budget.totalBudget)}</p>
            </>
          )}
        </div>
        <FinanceTable variant="embedded">
          <FinanceTable.Head>
            <tr>
              <FinanceTable.Th size="compact">
                {t('dashboard.opsBudget.colBudgetCode')}
              </FinanceTable.Th>
              <FinanceTable.Th size="compact" align="right">
                {t('dashboard.allocatedBudget')}
              </FinanceTable.Th>
            </tr>
          </FinanceTable.Head>
          <FinanceTable.Body>
            {UNIQUE_BUDGET_CODES.map((code) => (
              <FinanceTable.Row key={code} hover={false}>
                <FinanceTable.Td size="compact">
                  <span className="font-mono">{code}</span>{' '}
                  <span className="text-finance-muted">{t(`budgetCode.${code}`)}</span>
                </FinanceTable.Td>
                <FinanceTable.Td size="compact" align="right" className="tabular-nums">
                  {editing.budget ? (
                    <TextField
                      size="sm"
                      type="number"
                      inputMode="numeric"
                      aria-label={`${code} ${t('dashboard.allocatedBudget')}`}
                      value={tempBudget.byCode[code] || ''}
                      onChange={(e) =>
                        setTempBudget({
                          ...tempBudget,
                          byCode: { ...tempBudget.byCode, [code]: parseWholeNumber(e.target.value) }
                        })
                      }
                      className="ml-auto w-32 text-right sm:w-36"
                      placeholder="0"
                    />
                  ) : budget.byCode[code] ? (
                    krw(budget.byCode[code])
                  ) : (
                    '-'
                  )}
                </FinanceTable.Td>
              </FinanceTable.Row>
            ))}
          </FinanceTable.Body>
          <FinanceTable.Footer>
            <tr>
              <FinanceTable.Td size="compact" align="right" className="font-medium">
                {t('dashboard.codeTotal')}
              </FinanceTable.Td>
              <FinanceTable.Td size="compact" align="right" className="font-bold tabular-nums">
                {krw(codeTotal)}
              </FinanceTable.Td>
            </tr>
            {hasTotal && (
              <tr>
                <FinanceTable.Td size="compact" align="right" className="font-medium">
                  {t('dashboard.difference')}
                </FinanceTable.Td>
                <FinanceTable.Td
                  size="compact"
                  align="right"
                  className={`font-bold tabular-nums ${diff > 0 ? 'text-finance-danger' : 'text-finance-accent'}`}
                >
                  {diff > 0 ? '+' : ''}
                  {krw(diff)}
                </FinanceTable.Td>
              </tr>
            )}
          </FinanceTable.Footer>
        </FinanceTable>
      </SettingPanel>

      <SettingPanel
        title={t('dashboard.documentNoSettings')}
        editing={editing.docNo}
        dirty={tempDocNo !== docNo}
        saving={saving === 'docNo'}
        onEdit={() => {
          setTempDocNo(docNo)
          setFieldEditing('docNo', true)
        }}
        onCancel={() => setFieldEditing('docNo', false)}
        onSave={() => save('docNo', { documentNo: tempDocNo })}
      >
        {editing.docNo ? (
          <TextField
            size="sm"
            fullWidth
            autoFocus
            label={t('dashboard.documentNo')}
            value={tempDocNo}
            onChange={(e) => setTempDocNo(e.target.value)}
            className="font-mono"
            placeholder="KOR01-6762808-5xxx-KYSA2025KOR"
            autoComplete="off"
          />
        ) : (
          <>
            <p className="mb-1 text-sm text-finance-muted">{t('dashboard.documentNo')}</p>
            <p className="break-all font-mono text-sm font-medium">
              {docNo || t('dashboard.notSet')}
            </p>
          </>
        )}
        <p className="mt-1 text-xs text-finance-muted">{t('dashboard.documentNoHint')}</p>
      </SettingPanel>

      <SettingPanel
        title={t('dashboard.opsBudget.usdRateLabel')}
        editing={editing.rate}
        dirty={tempRate !== usdToKrwRate}
        canEdit={canEditRate}
        saving={saving === 'rate'}
        onEdit={() => {
          setTempRate(usdToKrwRate)
          setFieldEditing('rate', true)
        }}
        onCancel={() => setFieldEditing('rate', false)}
        onSave={() =>
          save('rate', { usdToKrwRate: Math.max(0, Math.floor(Number(tempRate)) || 0) })
        }
      >
        <p className="text-sm font-medium text-finance-text">
          {usdToKrwRate > 0
            ? `1 USD = ${krw(usdToKrwRate)}`
            : t('dashboard.opsBudget.usdRateNotSet')}
        </p>
        {canEditRate && editing.rate && (
          <div className="mt-2 flex items-center gap-2">
            <span className="text-sm text-finance-muted">1 USD =</span>
            <TextField
              size="sm"
              type="number"
              inputMode="numeric"
              min={0}
              step="1"
              aria-label={t('dashboard.opsBudget.usdRateLabel')}
              value={tempRate || ''}
              onChange={(e) => setTempRate(Number(e.target.value) || 0)}
              autoFocus
              className="w-36"
              placeholder="0"
            />
            <span className="text-sm text-finance-muted">KRW</span>
          </div>
        )}
        <p className="mt-1 text-xs text-finance-muted">{t('dashboard.opsBudget.usdRateHint')}</p>
      </SettingPanel>
    </div>
  )
}
