import { Button, TextField, Select, useToast } from 'trust-ui-react'
import { FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Project, ReceiptDisplaySize } from '../../types'
import { useUpdateProject } from '../../hooks/queries/useProjects'
import { DEFAULT_PER_KM_RATE } from '../ItemRow'
import { DEFAULT_RECEIPT_DISPLAY_SIZE } from '../../lib/receiptDisplaySize'
import UnsavedChangesGuard from './UnsavedChangesGuard'
import SaveRow from './SaveRow'
import { roleNameValues } from '../../lib/roleNames'
import { DEFAULT_APPROVAL_THRESHOLD } from '../../lib/roles'
import { DEFAULT_BUDGET_WARNING_THRESHOLD } from '../../lib/budgetUsage'
import { isProjectClosed } from '../../lib/projectClosed'

const digitsOnly = (value: string) => value.replace(/\D/g, '')
const withThousands = (digits: string) => (digits ? Number(digits).toLocaleString('ko-KR') : '')

function savedValues(project: Project) {
  return {
    name: project.name || '',
    description: project.description || '',
    documentNo: project.documentNo || '',
    threshold: String(project.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD),
    warningPct: String(project.budgetWarningThreshold ?? DEFAULT_BUDGET_WARNING_THRESHOLD),
    perKmRate: String(project.perKmRate ?? DEFAULT_PER_KM_RATE),
    ccReportTitle: project.corporateCardReportTitle || '',
    receiptSize: project.defaultReceiptDisplaySize ?? DEFAULT_RECEIPT_DISPLAY_SIZE
  }
}

type FormValues = ReturnType<typeof savedValues>

export default function ProjectGeneralSettings({ project }: { project: Project }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const updateProject = useUpdateProject()
  const saved = savedValues(project)
  const [values, setValues] = useState<FormValues>(saved)
  const closed = isProjectClosed(project)

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  const errors = {
    name: values.name.trim() ? undefined : t('project.nameRequired'),
    threshold: values.threshold ? undefined : t('project.valueRequired'),
    warningPct: !values.warningPct
      ? t('project.valueRequired')
      : Number(values.warningPct) > 100
        ? t('project.percentRange')
        : undefined,
    perKmRate: values.perKmRate ? undefined : t('project.valueRequired')
  }
  const invalid = Object.values(errors).some(Boolean)
  const dirty = (Object.keys(saved) as (keyof FormValues)[]).some(
    (key) => values[key] !== saved[key]
  )

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (closed || !dirty || invalid || updateProject.isPending) return
    try {
      await updateProject.mutateAsync({
        projectId: project.id,
        data: {
          name: values.name.trim(),
          description: values.description,
          documentNo: values.documentNo,
          directorApprovalThreshold: Number(values.threshold),
          budgetWarningThreshold: Number(values.warningPct),
          perKmRate: Number(values.perKmRate),
          corporateCardReportTitle: values.ccReportTitle.trim(),
          defaultReceiptDisplaySize: values.receiptSize
        }
      })
      setValues((prev) => ({ ...prev, name: prev.name.trim() }))
      toast({ variant: 'success', message: t('common.saved') })
    } catch (err) {
      console.error('Failed to save project settings:', err)
      toast({ variant: 'danger', message: t('settings.saveFailed') })
    }
  }

  return (
    <form onSubmit={handleSave} noValidate>
      <UnsavedChangesGuard when={dirty && !updateProject.isPending} />
      <fieldset disabled={closed} className="space-y-4">
        <TextField
          label={t('project.name')}
          required
          size="sm"
          fullWidth
          autoComplete="off"
          value={values.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder={t('project.namePlaceholder')}
          error={!!errors.name}
          errorMessage={errors.name}
        />
        <TextField
          label={t('project.description')}
          size="sm"
          fullWidth
          autoComplete="off"
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
          placeholder={t('project.descriptionPlaceholder')}
        />
        <TextField
          label={t('dashboard.documentNo')}
          size="sm"
          fullWidth
          autoComplete="off"
          value={values.documentNo}
          onChange={(e) => set('documentNo', e.target.value)}
          placeholder={t('project.documentNoPlaceholder')}
          helperText={t('project.documentNoHint')}
          className="font-mono"
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('project.directorThreshold')}
            size="sm"
            fullWidth
            inputMode="numeric"
            autoComplete="off"
            prefix="₩"
            value={withThousands(values.threshold)}
            onChange={(e) => set('threshold', digitsOnly(e.target.value))}
            error={!!errors.threshold}
            errorMessage={errors.threshold}
            helperText={t('project.directorThresholdHint', roleNameValues(t))}
          />
          <TextField
            label={t('budget.warningThreshold')}
            size="sm"
            fullWidth
            inputMode="numeric"
            autoComplete="off"
            suffix="%"
            value={values.warningPct}
            onChange={(e) => set('warningPct', digitsOnly(e.target.value))}
            error={!!errors.warningPct}
            errorMessage={errors.warningPct}
            helperText={t('budget.warningThresholdHint')}
          />
          <TextField
            label={t('project.perKmRate')}
            size="sm"
            fullWidth
            inputMode="numeric"
            autoComplete="off"
            prefix="₩"
            suffix="/ km"
            value={withThousands(values.perKmRate)}
            onChange={(e) => set('perKmRate', digitsOnly(e.target.value))}
            error={!!errors.perKmRate}
            errorMessage={errors.perKmRate}
            helperText={t('project.perKmRateHint')}
          />
          <div>
            <Select
              label={t('project.defaultReceiptSize')}
              size="sm"
              fullWidth
              options={[
                { value: 'normal', label: t('project.receiptSizeNormal') },
                { value: 'large', label: t('project.receiptSizeLarge') }
              ]}
              value={values.receiptSize}
              onChange={(v) => set('receiptSize', v as ReceiptDisplaySize)}
            />
            <p className="mt-1 text-xs text-finance-muted">{t('project.defaultReceiptSizeHint')}</p>
          </div>
        </div>

        <TextField
          label={t('project.corporateCardReportTitle')}
          size="sm"
          fullWidth
          autoComplete="off"
          value={values.ccReportTitle}
          onChange={(e) => set('ccReportTitle', e.target.value)}
          placeholder={t('settlement.corporateCardReport')}
          helperText={t('project.corporateCardReportTitleHint')}
        />

        <SaveRow dirty={dirty}>
          <Button
            shape="pill"
            type="submit"
            variant="primary"
            disabled={!dirty || invalid}
            loading={updateProject.isPending}
          >
            {t('common.save')}
          </Button>
        </SaveRow>
      </fieldset>
    </form>
  )
}
