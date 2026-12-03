import type { Project } from '../types'

/** A pending signup may request a project that is public, active, open and not deleted. */
export function isRequestable(p: Project): boolean {
  return p.visibility === 'public' && p.isActive === true && !p.closedAt && !p.deletedAt
}

/** Requestable projects only: the default project first, the rest by name (ko). */
export function orderSignupProjects(
  projects: Project[],
  defaultProjectId: string | null
): Project[] {
  const list = projects.filter(isRequestable)
  const def = defaultProjectId ? list.find((p) => p.id === defaultProjectId) : undefined
  const rest = list
    .filter((p) => p !== def)
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'ko'))
  return def ? [def, ...rest] : rest
}
