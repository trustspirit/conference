import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChecklistItem } from '../constants/reviewChecklist'
import { cn } from '../lib/cn'

interface Props {
  items: ChecklistItem[]
  stage: 'review' | 'approval' | 'settlement' | 'submission'
  excludeKeys?: string[]
}

const stageTone: Record<Props['stage'], { title: string; box: string }> = {
  submission: {
    title: 'text-finance-primary',
    box: 'border-finance-border bg-finance-primary-surface'
  },
  approval: {
    title: 'text-finance-accent',
    box: 'border-finance-success-border bg-finance-success-bg'
  },
  review: {
    title: 'text-finance-warning',
    box: 'border-finance-warning-border bg-finance-warning-bg'
  },
  settlement: {
    title: 'text-finance-warning',
    box: 'border-finance-warning-border bg-finance-warning-bg'
  }
}

function ChecklistItems({ items, className }: { items: ChecklistItem[]; className: string }) {
  const { t } = useTranslation()
  return (
    <ul className={cn('list-disc text-xs leading-relaxed text-finance-body', className)}>
      {items.map((item) => (
        <li key={item.key}>{t(`checklist.${item.key}`)}</li>
      ))}
    </ul>
  )
}

export default function ReviewChecklist({ items, stage, excludeKeys }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const tone = stageTone[stage]
  const visibleItems = excludeKeys?.length
    ? items.filter((item) => !excludeKeys.includes(item.key))
    : items

  return (
    <>
      <div className={cn('sticky top-20 hidden w-56 rounded-lg border p-4 lg:block', tone.box)}>
        <h4 className={cn('mb-3 text-xs font-semibold', tone.title)}>{t('checklist.title')}</h4>
        <ChecklistItems items={visibleItems} className="space-y-2 pl-4" />
      </div>

      <div className={cn('rounded-lg border lg:hidden', tone.box)}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={cn(
            'flex min-h-9 w-full items-center justify-between px-3 py-2 text-xs font-semibold',
            tone.title
          )}
        >
          {t('checklist.title')}
          <span className="text-[11px] font-medium">
            {open ? t('checklist.collapse') : t('checklist.expand')}
          </span>
        </button>
        {open && <ChecklistItems items={visibleItems} className="space-y-1.5 pb-3 pl-7 pr-3" />}
      </div>
    </>
  )
}
