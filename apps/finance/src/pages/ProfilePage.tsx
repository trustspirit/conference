import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import { FormSkeleton } from '../components/skeletons'
import PersonalSettings from '../components/settings/PersonalSettings'

export default function ProfilePage() {
  const { t } = useTranslation()
  const { appUser } = useAuth()

  return (
    <Layout>
      <div className="mx-auto max-w-2xl">
        <PageHeader title={t('project.personalSettings')} />
        {appUser ? (
          <div className="finance-panel rounded-lg p-4 sm:p-6">
            <PersonalSettings key={appUser.uid} appUser={appUser} />
          </div>
        ) : (
          <FormSkeleton fields={8} columns={2} />
        )}
      </div>
    </Layout>
  )
}
