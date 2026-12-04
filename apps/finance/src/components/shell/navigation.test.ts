import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useNavigation } from './navigation'

const state = vi.hoisted(() => ({
  systemRole: 'member' as string,
  projectRole: 'admin' as string | null,
  globalCount: 0,
  joinRequests: [] as unknown[],
  memberRoles: {} as Record<string, string>,
  joinRequestsProjectId: undefined as string | undefined,
  globalEnabled: undefined as boolean | undefined
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k })
}))
vi.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/' })
}))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: { uid: 'me', systemRole: state.systemRole } })
}))
vi.mock('../../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: { id: 'p1', memberRoles: state.memberRoles } })
}))
vi.mock('../../hooks/useProjectRole', () => ({
  useProjectRole: () => state.projectRole,
  effectiveSystemRole: (u: { systemRole?: string } | null) => u?.systemRole ?? null
}))
vi.mock('../../hooks/queries/useUsers', () => ({
  usePendingSignupCount: (enabled: boolean) => {
    state.globalEnabled = enabled
    return { data: enabled ? state.globalCount : undefined }
  }
}))
vi.mock('../../hooks/queries/useSignupRequest', () => ({
  useJoinRequests: (projectId: string | undefined) => {
    state.joinRequestsProjectId = projectId
    return { data: projectId ? state.joinRequests : undefined }
  }
}))

beforeEach(() => {
  state.systemRole = 'member'
  state.projectRole = 'admin'
  state.globalCount = 5
  state.joinRequests = [{ uid: 'a' }, { uid: 'b' }]
  state.memberRoles = {}
  state.joinRequestsProjectId = undefined
  state.globalEnabled = undefined
})

const badgeOf = (to: string) => {
  const { result } = renderHook(() => useNavigation())
  return result.current.management.find((i) => i.to === to)?.badge
}

describe('useNavigation signup badge', () => {
  it('shows this project’s join requests on the users item for a project admin', () => {
    expect(badgeOf('/admin/users')).toBe(2)
    expect(state.joinRequestsProjectId).toBe('p1')
    expect(state.globalEnabled).toBe(false)
  })

  it('does not count requesters who are already project members', () => {
    state.memberRoles = { a: 'user' }
    expect(badgeOf('/admin/users')).toBe(1)
  })

  it('shows no badge when the project has no requests', () => {
    state.joinRequests = []
    expect(badgeOf('/admin/users')).toBeUndefined()
  })

  it('keeps the global pending count on the super admin page for super_admin', () => {
    state.systemRole = 'super_admin'
    const { result } = renderHook(() => useNavigation())
    const superItem = result.current.management.find((i) => i.to === '/super-admin/users')
    const usersItem = result.current.management.find((i) => i.to === '/admin/users')
    expect(superItem?.badge).toBe(5)
    expect(usersItem?.badge).toBeUndefined()
    expect(state.joinRequestsProjectId).toBeUndefined()
  })

  it('shows nothing for non-admins and fetches nothing', () => {
    state.projectRole = 'user'
    renderHook(() => useNavigation())
    expect(state.globalEnabled).toBe(false)
    expect(state.joinRequestsProjectId).toBeUndefined()
  })
})

describe('useNavigation settings access', () => {
  const canAccess = () => renderHook(() => useNavigation()).result.current.canAccessSettings

  it('opens settings to the current conference admin on a member account', () => {
    state.systemRole = 'member'
    state.projectRole = 'admin'
    expect(canAccess()).toBe(true)
  })

  it('keeps settings closed to other members', () => {
    state.systemRole = 'member'
    state.projectRole = 'finance_prep'
    expect(canAccess()).toBe(false)
  })

  it('opens settings to a system admin only where they act as conference admin', () => {
    state.systemRole = 'admin'
    state.projectRole = 'admin'
    expect(canAccess()).toBe(true)
  })

  it('keeps settings closed to a system admin outside the conference', () => {
    state.systemRole = 'admin'
    state.projectRole = null
    expect(canAccess()).toBe(false)
  })

  it('opens settings to super admins (admin in every conference)', () => {
    state.systemRole = 'super_admin'
    state.projectRole = 'admin'
    expect(canAccess()).toBe(true)
  })
})

describe('useNavigation role names entry', () => {
  const roleItem = () =>
    renderHook(() => useNavigation()).result.current.management.find(
      (i) => i.to === '/super-admin/roles'
    )

  it('shows 역할 이름 right after the super admin users entry, for super_admin only', () => {
    state.systemRole = 'super_admin'
    const { result } = renderHook(() => useNavigation())
    const tos = result.current.management.map((i) => i.to)
    expect(tos.indexOf('/super-admin/roles')).toBe(tos.indexOf('/super-admin/users') + 1)
    expect(roleItem()?.label).toBe('nav.roleLabels')
  })

  it('hides it from conference admins and system admins', () => {
    state.systemRole = 'admin'
    expect(roleItem()).toBeUndefined()
    state.systemRole = 'member'
    expect(roleItem()).toBeUndefined()
  })
})
