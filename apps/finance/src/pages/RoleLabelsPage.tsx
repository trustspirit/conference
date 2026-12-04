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
type RoleNames = Record<Lang, string>
/** Raw field values of the roles the user has edited, kept as typed. */
type Edits = Partial<Record<RoleKey, RoleNames>>

function toDraft(labels: RoleLabels | undefined): Draft {
  const side = (lang: Lang) =>
    Object.fromEntries(ROLE_KEYS.map((key) => [key, labels?.[lang]?.[key] ?? ''])) as Record<
      RoleKey,
      string
    >
  return { ko: side('ko'), en: side('en') }
}

/** Edited roles over the saved names; untouched roles always show the latest save. */
function withEdits(saved: Draft, edits: Edits): Draft {
  const side = (lang: Lang) =>
    Object.fromEntries(
      ROLE_KEYS.map((key) => [key, edits[key]?.[lang] ?? saved[lang][key]])
    ) as Record<RoleKey, string>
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

const LANGS: readonly Lang[] = ['ko', 'en']

export default function RoleLabelsPage() {
  const { t, i18n } = useTranslation()
  const { appUser } = useAuth()
  const { currentProject } = useProject()
  const { toast } = useToast()
  const { data, isLoading } = useRoleLabels()
  const save = useSaveRoleLabels()
  const [edits, setEdits] = useState<Edits>({})
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)

  const saved = useMemo(() => toDraft(data), [data])
  const current = withEdits(saved, edits)
  // Compared trimmed, so a trailing space is kept in the field but is not a change.
  const dirty = (Object.keys(edits) as RoleKey[]).some((key) =>
    LANGS.some((l) => current[l][key].trim() !== saved[l][key].trim())
  )
  const hasSaved = Object.values(toLabels(saved)).some((side) => Object.keys(side).length > 0)

  if (effectiveSystemRole(appUser) !== 'super_admin') return <Navigate to="/" replace />

  const lang: Lang = i18n.language?.startsWith('en') ? 'en' : 'ko'
  const threshold = currentProject?.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD
  const amount = formatThreshold(t, threshold)

  const setName = (key: RoleKey, l: Lang, value: string) =>
    setEdits((prev) => ({
      ...prev,
      [key]: { ko: current.ko[key], en: current.en[key], ...prev[key], [l]: value }
    }))
  const resetRole = (key: RoleKey) => setEdits((prev) => ({ ...prev, [key]: { ko: '', en: '' } }))

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!dirty || saving) return
    setSaving(true)
    try {
      // Untouched roles take the latest saved names, so a change made meanwhile
      // (e.g. in another tab) is not written back over.
      await save.mutateAsync(toLabels(withEdits(saved, edits)))
      setEdits({})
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
        setSaving(true)
        try {
          await save.mutateAsync({ ko: {}, en: {} })
          setEdits({})
          toast({ variant: 'success', message: t('roleLabels.resetAllDone') })
        } catch (err) {
          console.error('Failed to reset role labels:', err)
          toast({ variant: 'danger', message: t('roleLabels.saveFailed') })
          throw err
        } finally {
          setSaving(false)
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
          disabled: isLoading || saving || (!hasSaved && !dirty)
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
                disabled={saving}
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
