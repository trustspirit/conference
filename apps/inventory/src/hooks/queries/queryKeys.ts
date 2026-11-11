import type { SortKey, SortDir } from '../../pages/items/types'

export interface ItemsFilterParams {
  projectId: string
  search: string
  locationFilter: string
  sortKey: SortKey
  sortDir: SortDir
}

export const queryKeys = {
  items: {
    all: (projectId: string) => ['inventory-items', projectId] as const,
    infinite: (params: ItemsFilterParams) => ['inventory-items', 'infinite', params] as const,
    dangling: () => ['inventory-items', 'dangling'] as const,
    allItems: () => ['inventory-items', 'all'] as const
  },
  projects: {
    all: () => ['inventory-projects'] as const,
    assigned: (ids: string[]) => ['inventory-projects', 'assigned', ids] as const
  },
  users: {
    all: () => ['inventory-users'] as const
  }
} as const
