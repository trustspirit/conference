import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import TextLink from '../TextLink'
import AskAiButton from './AskAiButton'
import { ChevronDownIcon } from '../Icons'
import { roleScreens, type GuideRole, type GuideScreenId } from '../../lib/usageGuide'
import { guideRoleName, screenName, sharedNames } from './guideCopy'
import { cn } from '../../lib/cn'

interface Props {
  role: GuideRole
  linksEnabled: boolean
  onAsk: (question: string) => void
}

export default function ScreenList({ role, linksEnabled, onAsk }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<GuideScreenId | null>(null)
  const baseId = useId()
  const names = sharedNames(t)

  return (
    <ul
      aria-label={t('usageGuide.toolsTitle')}
      className="divide-y divide-finance-border border-y border-finance-border"
    >
      {roleScreens(role).map((screen) => {
        const expanded = open === screen.id
        const panelId = `${baseId}-${screen.id}`
        const name = screenName(t, screen.id)
        return (
          <li key={screen.id}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setOpen(expanded ? null : screen.id)}
              className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-medium text-finance-text hover:text-finance-primary"
            >
              {name}
              <ChevronDownIcon
                className={cn(
                  'h-4 w-4 shrink-0 text-finance-muted transition-transform duration-200 motion-reduce:transition-none',
                  expanded && 'rotate-180'
                )}
              />
            </button>
            {expanded && (
              <div id={panelId} className="usage-guide-enter space-y-1.5 pb-4">
                {screen.details.map((detail) => (
                  <p key={detail} className="break-words text-sm leading-relaxed text-finance-body">
                    {t(`usageGuide.screens.${screen.id}.${detail}`, names)}
                  </p>
                ))}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-0.5">
                  {linksEnabled && screen.to && (
                    <TextLink to={screen.to}>{t('usageGuide.goToScreen')}</TextLink>
                  )}
                  <AskAiButton
                    onClick={() =>
                      onAsk(
                        t('usageGuide.screenAsk', { screen: name, role: guideRoleName(t, role) })
                      )
                    }
                  />
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
