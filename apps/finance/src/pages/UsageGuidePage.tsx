import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useChatContext } from '../contexts/ChatContext'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import { ChevronDownIcon } from '../components/Icons'
import { FormSkeleton } from '../components/skeletons'
import StageDetail from '../components/usageGuide/StageDetail'
import ScreenList from '../components/usageGuide/ScreenList'
import PermissionTable from '../components/usageGuide/PermissionTable'
import { guideRoleName } from '../components/usageGuide/guideCopy'
import { roleNameValues } from '../lib/roleNames'
import { useProjectRole } from '../hooks/useProjectRole'
import { DEFAULT_APPROVAL_THRESHOLD } from '../lib/roles'
import {
  GUIDE_STAGES,
  guideProjectRole,
  guideStartRole,
  pickerRoles,
  stageActive,
  type GuideRole,
  type GuideStage
} from '../lib/usageGuide'
import { cn } from '../lib/cn'

export default function UsageGuidePage() {
  const { t } = useTranslation()
  const { appUser } = useAuth()
  const { currentProject, loading } = useProject()
  const projectRole = useProjectRole()

  const header = <PageHeader title={t('usageGuide.title')} description={t('usageGuide.intro')} />

  // The viewer's role is unknown until the project list arrives.
  if (loading) {
    return (
      <Layout>
        <div className="mx-auto max-w-3xl">
          {header}
          <FormSkeleton fields={6} />
        </div>
      </Layout>
    )
  }

  const ownRole = currentProject ? guideStartRole(appUser, projectRole) : null

  return (
    <Layout>
      <div className="mx-auto max-w-3xl">
        {header}
        {/* Remount on a project switch so the chip starts on the new own role. */}
        <UsageGuide
          key={`${currentProject?.id ?? 'none'}-${ownRole ?? ''}`}
          ownRole={ownRole}
          startRole={ownRole ?? guideStartRole(appUser, null)}
          roles={pickerRoles(appUser)}
          threshold={currentProject?.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD}
        />
      </div>
    </Layout>
  )
}

function UsageGuide({
  ownRole,
  startRole,
  roles,
  threshold
}: {
  /** null when there is no current project: nothing to link to. */
  ownRole: GuideRole | null
  startRole: GuideRole
  roles: GuideRole[]
  threshold: number
}) {
  const { t } = useTranslation()
  const { askAssistant } = useChatContext()
  const [role, setRole] = useState<GuideRole>(startRole)
  const [stage, setStage] = useState<GuideStage>('create')
  const [tableOpen, setTableOpen] = useState(false)
  const tableId = useId()
  const linksEnabled = ownRole !== null && role === ownRole

  return (
    <div className="space-y-8">
      <section>
        {/* Phones pick the role from a select; wider screens get the chip row. Same state. */}
        <div data-testid="role-select" className="sm:hidden">
          <Select
            label={t('usageGuide.roleLabel')}
            aria-label={t('usageGuide.roleLabel')}
            options={roles.map((r) => ({
              value: r,
              label:
                r === ownRole
                  ? `${guideRoleName(t, r)} · ${t('usageGuide.ownRole')}`
                  : guideRoleName(t, r)
            }))}
            value={role}
            onChange={(v) => setRole(v as GuideRole)}
            fullWidth
          />
        </div>
        <h2 className="mb-2 hidden text-xs font-medium text-finance-muted sm:block">
          {t('usageGuide.roleLabel')}
        </h2>
        <div
          role="group"
          aria-label={t('usageGuide.roleLabel')}
          className="hidden flex-wrap gap-2 sm:flex"
        >
          {roles.map((r) => {
            const pressed = r === role
            return (
              <button
                key={r}
                type="button"
                aria-pressed={pressed}
                onClick={() => setRole(r)}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition-colors duration-200 motion-reduce:transition-none',
                  pressed
                    ? 'border-finance-primary bg-finance-primary text-white'
                    : 'border-finance-border bg-finance-panel text-finance-body hover:border-finance-primary'
                )}
              >
                {guideRoleName(t, r)}
                {r === ownRole && (
                  <span className={pressed ? 'text-white/75' : 'text-finance-muted'}>
                    {' · '}
                    {t('usageGuide.ownRole')}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xs font-medium text-finance-muted">{t('usageGuide.flowLabel')}</h2>
        <div className="relative">
          <span
            aria-hidden="true"
            className="absolute left-[12.5%] right-[12.5%] top-1/2 h-px -translate-y-1/2 bg-finance-border"
          />
          <ol aria-label={t('usageGuide.flowLabel')} className="relative grid grid-cols-4">
            {GUIDE_STAGES.map((s) => {
              const active = stageActive(guideProjectRole(role), s)
              const selected = s === stage
              return (
                <li key={s} className="relative flex justify-center">
                  <button
                    type="button"
                    aria-pressed={selected}
                    data-active={String(active)}
                    onClick={() => setStage(s)}
                    className={cn(
                      'min-w-[3.75rem] rounded-full border px-3 py-1.5 text-sm transition-colors duration-200 motion-reduce:transition-none sm:min-w-[5rem]',
                      active
                        ? 'border-finance-primary bg-finance-primary text-white'
                        : 'border-finance-border bg-finance-panel text-finance-muted',
                      selected && 'font-semibold ring-2 ring-finance-primary ring-offset-2'
                    )}
                  >
                    {t(`usageGuide.stages.${s}.name`)}
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
        <p className="mt-3 text-xs text-finance-muted">{t('usageGuide.flowLegend')}</p>
        <p className="mt-1 text-xs text-finance-muted">
          {t('usageGuide.closedNote', roleNameValues(t))}
        </p>
      </section>

      <section
        key={`${role}-${stage}`}
        className="usage-guide-enter border-y border-finance-border py-5"
      >
        <StageDetail
          role={role}
          stage={stage}
          threshold={threshold}
          linksEnabled={linksEnabled}
          onAsk={askAssistant}
        />
      </section>

      <section>
        <h2 className="mb-2 text-base font-semibold text-finance-text">
          {t('usageGuide.toolsTitle')}
        </h2>
        <ScreenList key={role} role={role} linksEnabled={linksEnabled} onAsk={askAssistant} />
      </section>

      <section>
        <button
          type="button"
          aria-expanded={tableOpen}
          aria-controls={tableId}
          onClick={() => setTableOpen((v) => !v)}
          className="finance-text-link text-sm"
        >
          {tableOpen ? t('usageGuide.tableHide') : t('usageGuide.tableShow')}
          <ChevronDownIcon
            className={cn(
              'h-3.5 w-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none',
              tableOpen && 'rotate-180'
            )}
          />
        </button>
        <div id={tableId} className={tableOpen ? 'mt-3' : undefined}>
          {tableOpen && <PermissionTable selected={guideProjectRole(role)} />}
        </div>
      </section>
    </div>
  )
}
