import type { UserRole } from '../types'

export function isAdmin(role: UserRole | null | undefined): boolean {
  return role === 'admin'
}

export function canWrite(role: UserRole | null | undefined): boolean {
  return role === 'admin' || role === 'writer'
}

export function canMoveItems(role: UserRole | null | undefined): boolean {
  return role === 'admin'
}

export function getDefaultRoute(role: UserRole | null | undefined): string {
  return role ? '/items' : '/login'
}
