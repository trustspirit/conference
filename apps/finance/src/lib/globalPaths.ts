/** Pages that span every conference: the header names no current one there. */
export const GLOBAL_PATHS = ['/admin/archived-reports', '/super-admin/users', '/super-admin/roles']

/** Detail routes belong to one project; after a switch they fall back to their list (a request's is the main page). */
export function listRouteAfterSwitch(pathname: string): string | null {
  if (/^\/admin\/settlement\/[^/]+$/.test(pathname)) return '/admin/settlements'
  if (/^\/request\/[^/]+$/.test(pathname)) return '/'
  return null
}
