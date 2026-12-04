import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import type { ProjectRole } from '../../types'
import TextLink from '../TextLink'
import { ChevronDownIcon } from '../Icons'
import { roleTools, type GuideToolId } from '../../lib/usageGuide'

interface Props {
  role: ProjectRole
  linksEnabled: boolean
  onAsk: (question: string) => void
}

export default function ToolList({ role, linksEnabled, onAsk }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<GuideToolId | null>(null)
  const baseId = useId()
  const tools = roleTools(role)

  return (
    <ul
      aria-label={t('usageGuide.toolsTitle')}
      className="divide-y divide-finance-border border-y border-finance-border"
    >
      {tools.map((tool) => {
        const expanded = open === tool.id
        const panelId = `${baseId}-${tool.id}`
        return (
          <li key={tool.id}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setOpen(expanded ? null : tool.id)}
              className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-medium text-finance-text hover:text-finance-primary"
            >
              {t(`usageGuide.tools.${tool.id}.name`)}
              <ChevronDownIcon
                className={`h-4 w-4 shrink-0 text-finance-muted transition-transform duration-200 motion-reduce:transition-none ${
                  expanded ? 'rotate-180' : ''
                }`}
              />
            </button>
            {expanded && (
              <div id={panelId} className="usage-guide-enter pb-4">
                <p className="break-words text-sm leading-relaxed text-finance-body">
                  {t(`usageGuide.tools.${tool.id}.desc`)}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                  {linksEnabled && tool.to && (
                    <TextLink to={tool.to}>{t('usageGuide.goToScreen')}</TextLink>
                  )}
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onAsk(t(`usageGuide.tools.${tool.id}.ask`))}
                    >
                      {t('usageGuide.askAi')}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
