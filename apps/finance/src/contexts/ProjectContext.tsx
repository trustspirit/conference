import { createContext, useContext, useState, useMemo, ReactNode, Fragment } from 'react'
import { useAuth } from './AuthContext'
import { useProjects } from '../hooks/queries/useProjects'
import { Project } from '../types'

const STORAGE_KEY = 'selectedProjectId'

interface ProjectContextType {
  currentProject: Project | null
  projects: Project[]
  loading: boolean
  setCurrentProject: (project: Pick<Project, 'id'>) => void
}

const ProjectContext = createContext<ProjectContextType | null>(null)

export function ProjectProvider({ children }: { children: ReactNode }) {
  const { appUser } = useAuth()
  const { data: projects = [], isLoading } = useProjects(appUser)
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEY)
  )
  const [switchCount, setSwitchCount] = useState(0)

  const currentProject = useMemo(
    () => projects.find((p) => p.id === selectedId) ?? projects[0] ?? null,
    [projects, selectedId]
  )

  const setCurrentProject = (project: Pick<Project, 'id'>) => {
    localStorage.setItem(STORAGE_KEY, project.id)
    if (project.id === currentProject?.id) return
    setSelectedId(project.id)
    setSwitchCount((n) => n + 1)
  }

  return (
    <ProjectContext.Provider
      value={{ currentProject, projects, loading: isLoading, setCurrentProject }}
    >
      {/* Remount the app below on an explicit switch so no filter, open dialog or
          half-typed form from the previous project survives. Only explicit
          switches bump the key, so the initial load does not remount anything. */}
      <Fragment key={switchCount}>{children}</Fragment>
    </ProjectContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProject() {
  const ctx = useContext(ProjectContext)
  if (!ctx) throw new Error('useProject must be used within ProjectProvider')
  return ctx
}
