import { type ReactNode } from 'react'
import { Tabs as TuiTabs } from 'trust-ui-react'

export interface TabDef<K extends string> {
  key: K
  label: ReactNode
}

interface TabsProps<K extends string> {
  tabs: TabDef<K>[]
  active: K
  onChange: (key: K) => void
  className?: string
}

export default function Tabs<K extends string>({
  tabs,
  active,
  onChange,
  className = ''
}: TabsProps<K>) {
  if (tabs.length <= 1) return null
  return (
    <TuiTabs value={active} onChange={(value) => onChange(value as K)} className={className}>
      <TuiTabs.List>
        {tabs.map((tab) => (
          <TuiTabs.Trigger key={tab.key} value={tab.key}>
            {tab.label}
          </TuiTabs.Trigger>
        ))}
      </TuiTabs.List>
    </TuiTabs>
  )
}
