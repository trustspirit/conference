import { useTranslation } from 'react-i18next'
import type { ProjectRole } from '../../types'
import { ACTION_PERMISSIONS } from '../../lib/permissions'
import { GUIDE_ROLES, TABLE_ACTIONS } from '../../lib/usageGuide'
import { actionKey, sharedNames } from './guideCopy'
import { cn } from '../../lib/cn'

const allowedRoles = (action: (typeof TABLE_ACTIONS)[number]) =>
  GUIDE_ROLES.filter((role) => ACTION_PERMISSIONS[action].includes(role))

/**
 * Every action × role. Below lg it is a list of actions with the allowed roles as
 * wrapped tags, so nothing scrolls sideways on a phone; from lg up it is a 9-column table.
 */
export default function PermissionTable({ selected }: { selected: ProjectRole }) {
  const { t } = useTranslation()
  const names = sharedNames(t)
  const highlight = (role: ProjectRole) => (role === selected ? 'bg-finance-primary-subtle' : '')

  return (
    <>
      <ul
        data-testid="permission-list"
        aria-label={t('usageGuide.tableLabel')}
        className="divide-y divide-finance-border-soft border-y border-finance-border lg:hidden"
      >
        {TABLE_ACTIONS.map((action) => {
          const roles = allowedRoles(action)
          return (
            <li key={action} data-action={action} className="py-3">
              <p className="text-sm text-finance-text">
                {t(`usageGuide.actions.${actionKey(action)}`, names)}
              </p>
              {roles.length > 0 ? (
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {roles.map((role) => (
                    <li
                      key={role}
                      data-selected={String(role === selected)}
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-xs transition-colors duration-200 motion-reduce:transition-none',
                        role === selected
                          ? 'border-finance-primary bg-finance-primary text-white'
                          : 'border-finance-border text-finance-body'
                      )}
                    >
                      {t(`role.${role}`)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-xs text-finance-muted">–</p>
              )}
            </li>
          )
        })}
      </ul>

      <table
        data-testid="permission-table"
        aria-label={t('usageGuide.tableLabel')}
        className="hidden w-full table-fixed border-collapse border-y border-finance-border text-sm lg:table"
      >
        <thead>
          <tr className="border-b border-finance-border text-xs text-finance-muted">
            <th scope="col" className="w-32 py-2 pr-3 text-left font-medium">
              {t('usageGuide.tableAction')}
            </th>
            {GUIDE_ROLES.map((role) => (
              <th
                key={role}
                scope="col"
                data-selected={String(role === selected)}
                className={cn(
                  'break-keep hyphens-auto px-1 py-2 text-center align-bottom tracking-tight [overflow-wrap:anywhere] font-medium transition-colors duration-200 motion-reduce:transition-none',
                  highlight(role),
                  role === selected && 'text-finance-primary'
                )}
              >
                {t(`role.${role}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TABLE_ACTIONS.map((action) => (
            <tr key={action} className="border-b border-finance-border-soft last:border-b-0">
              <th scope="row" className="py-2 pr-3 text-left font-normal text-finance-text">
                {t(`usageGuide.actions.${actionKey(action)}`, names)}
              </th>
              {GUIDE_ROLES.map((role) => {
                const allowed = ACTION_PERMISSIONS[action].includes(role)
                return (
                  <td
                    key={role}
                    data-selected={String(role === selected)}
                    data-allowed={String(allowed)}
                    className={cn(
                      'relative px-1 py-2 text-center transition-colors duration-200 motion-reduce:transition-none',
                      highlight(role),
                      allowed ? 'font-semibold text-finance-primary' : 'text-finance-muted'
                    )}
                  >
                    <span aria-hidden="true">{allowed ? '✓' : '–'}</span>
                    <span className="sr-only">
                      {allowed ? t('usageGuide.allowed') : t('usageGuide.notAllowed')}
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
