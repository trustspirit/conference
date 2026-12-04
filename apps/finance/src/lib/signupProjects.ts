import type { PublicProject } from '../types'

/** The default project first, the rest by name (ko). */
export function orderSignupProjects(
  projects: PublicProject[],
  defaultProjectId: string | null
): PublicProject[] {
  const def = defaultProjectId ? projects.find((p) => p.id === defaultProjectId) : undefined
  const rest = projects.filter((p) => p !== def).sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  return def ? [def, ...rest] : rest
}
