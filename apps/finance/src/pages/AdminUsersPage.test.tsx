import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ProjectMember } from '../hooks/queries/useProjectMembers'

vi.mock('@conference/firebase', () => ({
  app: {},
  db: {},
  auth: {},
  functions: {},
  googleProvider: {},
  convertTimestamp: vi.fn(),
  Timestamp: {},
  isInAppBrowser: false
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } }),
  initReactI18next: { type: '3rdParty', init: () => {} }
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  Select: ({
    options,
    value,
    disabled,
    'aria-label': ariaLabel
  }: {
    options: Array<{ value: string; label: string }>
    value: string
    disabled?: boolean
    'aria-label'?: string
  }) => (
    <select aria-label={ariaLabel} value={value} disabled={disabled} onChange={() => {}}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}))

import { MemberControls } from './AdminUsersPage'

const member = (systemRole: string, projectRole = 'user') =>
  ({ uid: 'm1', email: 'm@x.com', systemRole, projectRole }) as unknown as ProjectMember

const renderControls = (m: ProjectMember) =>
  render(<MemberControls member={m} isMe={false} onRoleChange={vi.fn()} onRemove={vi.fn()} />)

describe('MemberControls', () => {
  it('locks a system admin to admin with a hint and keeps the remove menu', () => {
    renderControls(member('admin', 'finance_prep'))
    const select = screen.getByLabelText('role.label') as HTMLSelectElement
    expect(select.value).toBe('admin')
    expect(select).toBeDisabled()
    expect(screen.getByText('members.systemAdminRoleHint')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'common.more' })).not.toBeDisabled()
  })

  it('leaves a regular member editable with no hint', () => {
    renderControls(member('member', 'finance_prep'))
    const select = screen.getByLabelText('role.label') as HTMLSelectElement
    expect(select.value).toBe('finance_prep')
    expect(select).not.toBeDisabled()
    expect(screen.queryByText('members.systemAdminRoleHint')).not.toBeInTheDocument()
  })
})
