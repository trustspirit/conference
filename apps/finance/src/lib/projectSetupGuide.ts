export type SetupGuideItemId =
  | 'basics'
  | 'documentNo'
  | 'budget'
  | 'usdRate'
  | 'threshold'
  | 'warning'
  | 'perKm'
  | 'cardTitle'
  | 'opsBudget'
  | 'members'
  | 'visibility'

export interface SetupGuideItem {
  id: SetupGuideItemId
  to: string
}

// Order = suggested setup order.
export const SETUP_GUIDE_ITEMS: readonly SetupGuideItem[] = [
  { id: 'basics', to: '/settings' },
  { id: 'documentNo', to: '/settings' },
  { id: 'budget', to: '/admin/dashboard' },
  { id: 'usdRate', to: '/admin/dashboard' },
  { id: 'threshold', to: '/settings' },
  { id: 'warning', to: '/settings' },
  { id: 'perKm', to: '/settings' },
  { id: 'cardTitle', to: '/settings' },
  { id: 'opsBudget', to: '/admin/dashboard?tab=opsBudget' },
  { id: 'members', to: '/admin/users' },
  { id: 'visibility', to: '/settings' }
]

export function guideKey(id: SetupGuideItemId, part: 'title' | 'owner' | 'body' | 'ask'): string {
  return `setupGuide.items.${id}.${part}`
}
