import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Tabs } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { effectiveSystemRole } from '../hooks/useProjectRole'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import UnassignedUsersTab from '../components/SuperAdminUsersPage/UnassignedUsersTab'
import AllUsersTab from '../components/SuperAdminUsersPage/AllUsersTab'

type Tab = 'unassigned' | 'all'

export default function SuperAdminUsersPage() {
  const { t } = useTranslation()
  const { appUser } = useAuth()
  const [tab, setTab] = useState<Tab>('unassigned')
  if (effectiveSystemRole(appUser) !== 'super_admin') return <Navigate to="/" replace />
  return (
    <Layout>
      <PageHeader
        title={t('superAdmin.title')}
        description={t('superAdmin.description')}
        action={{ label: t('users.title'), to: '/admin/users', variant: 'link' }}
      />
      <Tabs value={tab} onChange={(v) => setTab(v as Tab)}>
        <Tabs.List className="mb-4">
          <Tabs.Trigger value="unassigned">{t('superAdmin.tabPending')}</Tabs.Trigger>
          <Tabs.Trigger value="all">{t('superAdmin.tabAll')}</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="unassigned">
          <UnassignedUsersTab />
        </Tabs.Content>
        <Tabs.Content value="all">
          <AllUsersTab />
        </Tabs.Content>
      </Tabs>
    </Layout>
  )
}
