import { useMemo, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { effectiveSystemRole } from '../hooks/useProjectRole'
import {
  ROLE_LABEL_MAX_LENGTH,
  useRoleLabels,
  useSaveRoleLabels
} from '../hooks/queries/useRoleLabels'
import { ROLE_KEYS, type RoleKey, type RoleLabels } from '../lib/roleNames'
import { DEFAULT_APPROVAL_THRESHOLD } from '../lib/roles'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import { FormSkeleton } from '../components/skeletons'
import UnsavedChangesGuard from '../components/settings/UnsavedChangesGuard'
import ConfirmActionDialog, { type ConfirmAction } from '../components/settings/ConfirmActionDialog'
import RequestFormActions from '../components/requestForm/RequestFormActions'
import RoleLabelRow, { type Lang } from '../components/roleLabels/RoleLabelRow'
import { formatThreshold, toolName } from '../components/usageGuide/guideCopy'
import { commonToolIds } from '../components/roleLabels/permissionSummary'

type Draft = Record<Lang, Record<RoleKey, string>>

function toDraft(labels: RoleLabels | undefined): Draft {
  const side = (lang: Lang) =>
    Object.fromEntries(ROLE_KEYS.map((key) => [key, labels?.[lang]?.[key] ?? ''])) as Record<
      RoleKey,
      string
    >
  return { ko: side('ko'), en: side('en') }
}

/** The doc to write: trimmed, blank names left out so they fall back to the default. */
function toLabels(draft: Draft): Required<RoleLabels> {
  const side = (lang: Lang) =>
    Object.fromEntries(
      ROLE_KEYS.map((key) => [key, draft[lang][key].trim()]).filter(([, name]) => name)
    )
  return { ko: side('ko'), en: side('en') }
}

const sameLabels = (a: Draft, b: Draft) =>
  JSON.stringify(toLabels(a)) === JSON.stringify(toLabels(b))

export default function RoleLabelsPage() {
  const { t, i18n } = useTranslation()
  const { appUser } = useAuth()
  const { currentProject } = useProject()
  const { toast } = useToast()
  const { data, isLoading } = useRoleLabels()
  const save = useSaveRoleLabels()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)

  const saved = useMemo(() => toDraft(data), [data])
  // Until the first edit the fields follow the saved doc, so a save (or another
  // admin's change) shows up without resetting anything by hand.
  const current = draft ?? saved
  const dirty = !sameLabels(current, saved)
  const hasSaved = Object.values(toLabels(saved)).some((side) => Object.keys(side).length > 0)

  if (effectiveSystemRole(appUser) !== 'super_admin') return <Navigate to="/" replace />

  const lang: Lang = i18n.language?.startsWith('en') ? 'en' : 'ko'
  const threshold = currentProject?.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD
  const amount = formatThreshold(t, threshold)

  const update = (next: Draft) => setDraft(sameLabels(next, saved) ? null : next)
  const setName = (key: RoleKey, l: Lang, value: string) =>
    update({ ...current, [l]: { ...current[l], [key]: value } })
  const resetRole = (key: RoleKey) =>
    update({ ko: { ...current.ko, [key]: '' }, en: { ...current.en, [key]: '' } })

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!dirty || saving) return
    setSaving(true)
    try {
      await save.mutateAsync(toLabels(current))
      setDraft(null)
      toast({ variant: 'success', message: t('common.saved') })
    } catch (err) {
      console.error('Failed to save role labels:', err)
      toast({ variant: 'danger', message: t('roleLabels.saveFailed') })
    } finally {
      setSaving(false)
    }
  }

  const askResetAll = () =>
    setConfirm({
      title: t('roleLabels.resetAllTitle'),
      message: t('roleLabels.resetAllConfirm', { count: ROLE_KEYS.length }),
      confirmLabel: t('roleLabels.resetAll'),
      tone: 'danger',
      run: async () => {
        try {
          await save.mutateAsync({ ko: {}, en: {} })
          setDraft(null)
          toast({ variant: 'success', message: t('roleLabels.resetAllDone') })
        } catch (err) {
          console.error('Failed to reset role labels:', err)
          toast({ variant: 'danger', message: t('roleLabels.saveFailed') })
          throw err
        }
      }
    })

  return (
    <Layout>
      <UnsavedChangesGuard when={dirty && !saving} />
      <PageHeader
        title={t('roleLabels.title')}
        description={t('roleLabels.description')}
        action={{
          label: t('roleLabels.resetAll'),
          onClick: askResetAll,
          variant: 'outline',
          disabled: isLoading || (!hasSaved && !dirty)
        }}
      />

      {isLoading ? (
        <FormSkeleton fields={6} columns={2} />
      ) : (
        <form onSubmit={handleSave} noValidate>
          <p className="mb-2 text-xs leading-relaxed text-finance-muted">
            {currentProject
              ? t('roleLabels.thresholdProject', { project: currentProject.name, amount })
              : t('roleLabels.thresholdDefault', { amount })}{' '}
            {t('roleLabels.commonTools', {
              tools: commonToolIds()
                .map((id) => toolName(t, id))
                .join(t('usageGuide.listSeparator'))
            })}
          </p>
          <ul className="divide-y divide-finance-border border-y border-finance-border">
            {ROLE_KEYS.map((key) => (
              <RoleLabelRow
                key={key}
                roleKey={key}
                lang={lang}
                names={{ ko: current.ko[key], en: current.en[key] }}
                maxLength={ROLE_LABEL_MAX_LENGTH}
                threshold={threshold}
                onChange={(l, value) => setName(key, l, value)}
                onReset={() => resetRole(key)}
              />
            ))}
          </ul>
          <div className="mt-6">
            <RequestFormActions
              leading={
                dirty && (
                  <span className="text-xs text-finance-warning">{t('settings.unsavedBadge')}</span>
                )
              }
              submitLabel={t('common.save')}
              submitting={saving}
              disabled={!dirty}
            />
          </div>
        </form>
      )}

      <ConfirmActionDialog action={confirm} onClose={() => setConfirm(null)} />
    </Layout>
  )
}
