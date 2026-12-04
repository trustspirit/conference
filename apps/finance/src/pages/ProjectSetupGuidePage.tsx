import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import { useProject } from '../contexts/ProjectContext'
import { useChatContext } from '../contexts/ChatContext'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import TextLink from '../components/TextLink'
import { FormSkeleton } from '../components/skeletons'
import { useProjectRole } from '../hooks/useProjectRole'
import { SETUP_GUIDE_ITEMS, guideKey } from '../lib/projectSetupGuide'
import { roleNameValues } from '../lib/roleNames'

export default function ProjectSetupGuidePage() {
  const { t } = useTranslation()
  const { currentProject, loading: projectsLoading } = useProject()
  const { askAssistant } = useChatContext()
  const projectRole = useProjectRole()
  const roles = roleNameValues(t)

  const header = (
    <PageHeader
      title={t('setupGuide.title')}
      description={t('setupGuide.intro')}
      backTo="/settings"
    />
  )

  // Same as SettingsPage: the project role is unknown until the project list arrives.
  if (projectsLoading) {
    return (
      <Layout>
        <div className="mx-auto max-w-2xl">
          {header}
          <FormSkeleton fields={6} />
        </div>
      </Layout>
    )
  }

  if (projectRole !== 'admin' || !currentProject) {
    return <Navigate to="/" replace />
  }

  return (
    <Layout>
      <div className="mx-auto max-w-2xl">
        {header}
        <ol
          aria-label={t('setupGuide.title')}
          className="divide-y divide-finance-border border-y border-finance-border"
        >
          {SETUP_GUIDE_ITEMS.map((item, i) => (
            <li key={item.id} className="flex gap-4 py-5 sm:gap-6">
              <span
                aria-hidden="true"
                className="w-6 shrink-0 pt-px text-right text-sm tabular-nums text-finance-muted"
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-finance-text">
                  {t(guideKey(item.id, 'title'))}
                </h2>
                <p className="mt-1 text-xs text-finance-muted">
                  {t('setupGuide.owner')}: {t(guideKey(item.id, 'owner'), roles)}
                </p>
                <p className="mt-2 break-words text-sm leading-relaxed text-finance-text">
                  {t(guideKey(item.id, 'body'), roles)}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <TextLink to={item.to}>{t('setupGuide.goToSetting')}</TextLink>
                  {/* trust-ui CSS is unlayered, so layout classes must live on this wrapper */}
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => askAssistant(t(guideKey(item.id, 'ask')))}
                    >
                      {t('setupGuide.askAi')}
                    </Button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6">
          <TextLink to="/guide">{t('usageGuide.setupGuideLink')}</TextLink>
        </p>
      </div>
    </Layout>
  )
}
