export const queryKeys = {
  requests: {
    all: (projectId: string) => ['requests', projectId] as const,
    byUser: (projectId: string, uid: string) => ['requests', projectId, 'user', uid] as const,
    detail: (id: string) => ['requests', id] as const,
    byIds: (requestIds: string[]) => ['requests', 'byIds', ...requestIds] as const,
    approved: (projectId: string) => ['requests', projectId, 'approved'] as const,
    byStatus: (projectId: string, statuses: string, committee?: string) =>
      ['requests', projectId, 'byStatus', statuses, committee] as const,
    resubmissionCount: (requestId: string) => ['requests', 'resubmissionCount', requestId] as const,
    ownResubmission: (requestId: string, uid: string) =>
      ['requests', 'ownResubmission', requestId, uid] as const,
    infinite: (projectId: string, sort?: string, committee?: string, corporateCardOnly?: boolean) =>
      ['requests', projectId, 'infinite', sort, committee, corporateCardOnly] as const,
    infiniteByStatus: (
      projectId: string,
      status: string,
      sort?: string,
      committee?: string,
      corporateCardOnly?: boolean
    ) => ['requests', projectId, 'infinite', status, sort, committee, corporateCardOnly] as const,
    full: (projectId: string, status?: string, committee?: string) =>
      ['requests', projectId, 'full', status, committee] as const,
    infiniteByUser: (projectId: string, uid: string) =>
      ['requests', projectId, 'infinite', 'user', uid] as const
  },
  projectSummaries: {
    all: () => ['projectSummaries'] as const
  },
  projects: {
    root: () => ['projects'] as const,
    all: (uid: string) => ['projects', uid] as const,
    deleted: () => ['projects', 'deleted'] as const,
    detail: (projectId: string) => ['projects', 'detail', projectId] as const,
    members: (projectId: string) => ['projects', projectId, 'members'] as const,
    public: () => ['projects', 'public'] as const,
    joinRequests: (projectId: string) => ['projects', projectId, 'joinRequests'] as const
  },
  settlements: {
    detail: (id: string) => ['settlements', id] as const,
    infinite: (projectId: string, committee?: string) =>
      ['settlements', projectId, 'infinite', committee] as const,
    batch: (projectId: string, batchId: string, committee?: string) =>
      ['settlements', projectId, 'batch', batchId, committee] as const,
    byRequest: (projectId: string, requestId: string, committee?: string) =>
      ['settlements', projectId, 'byRequest', requestId, committee] as const
  },
  users: {
    all: () => ['users'] as const,
    detail: (uid: string) => ['users', uid] as const,
    infinite: () => ['users', 'infinite'] as const
  },
  dashboard: {
    stats: (projectId: string) => ['dashboard', projectId, 'stats'] as const
  },
  budget: {
    usage: (projectId: string) => ['budget', projectId, 'usage'] as const
  },
  opsBudget: {
    inclusions: (projectId: string) => ['opsBudget', projectId, 'inclusions'] as const,
    includableItems: (projectId: string) => ['opsBudget', projectId, 'includable'] as const
  },
  settings: {
    global: () => ['settings', 'global'] as const
  },
  config: {
    roleLabels: () => ['config', 'roleLabels'] as const
  }
} as const
