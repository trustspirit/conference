import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useProject } from '../../contexts/ProjectContext'
import { useProjectRole } from '../../hooks/useProjectRole'
import { can } from '../../lib/permissions'
import { isProjectClosed } from '../../lib/projectClosed'
import { GLOBAL_PATHS } from '../../lib/globalPaths'
import { PlusIcon } from '../Icons'

const HIDDEN_PATHS = ['/', '/request/new', ...GLOBAL_PATHS]

/** Header shortcut to the request form; home has its own button, so it stays off there. */
export default function NewRequestAction() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { currentProject } = useProject()
  const role = useProjectRole()

  if (
    HIDDEN_PATHS.includes(pathname) ||
    pathname.startsWith('/request/resubmit/') ||
    !currentProject ||
    isProjectClosed(currentProject) ||
    !can(role, 'request.create')
  ) {
    return null
  }

  return (
    <>
      <Link
        to="/request/new"
        className="hidden whitespace-nowrap rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-finance-primary transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:inline-flex"
      >
        {t('nav.newRequest')}
      </Link>
      <Link
        to="/request/new"
        aria-label={t('myRequests.newRequest')}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white sm:hidden"
      >
        <PlusIcon className="h-5 w-5" />
      </Link>
    </>
  )
}
