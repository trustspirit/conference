import { useTranslation } from 'react-i18next'
import TextLink from '../TextLink'
import AskAiButton from './AskAiButton'
import {
  guideProjectRole,
  roleNotes,
  stageActive,
  stageScope,
  type GuideRole,
  type GuideStage
} from '../../lib/usageGuide'
import {
  approveLimitText,
  bandLabels,
  directorRequestApprovers,
  directorRoles,
  guideRoleName,
  roleList,
  sharedNames,
  stageLink,
  stageRoles
} from './guideCopy'
import { cn } from '../../lib/cn'

interface Props {
  role: GuideRole
  stage: GuideStage
  threshold: number
  /** Links are offered only when the selected role is the viewer's own, in a current project. */
  linksEnabled: boolean
  onAsk: (question: string) => void
}

export default function StageDetail({ role, stage, threshold, linksEnabled, onAsk }: Props) {
  const { t } = useTranslation()
  const projectRole = guideProjectRole(role)
  const active = stageActive(projectRole, stage)
  const bands = bandLabels(t, threshold)
  const link = linksEnabled ? stageLink(projectRole, stage) : undefined
  const steps = t(`usageGuide.stages.${stage}.steps`, {
    limitRule: approveLimitText(t, threshold),
    ...sharedNames(t)
  }).split('\n')
  const notes = roleNotes(role, stage)
  const scope =
    stage === 'review' || stage === 'approve' ? stageScope(projectRole, stage, threshold) : []

  return (
    <div>
      <h2 className="text-lg font-semibold text-finance-text">
        {t(`usageGuide.stages.${stage}.name`)}
      </h2>
      <p className="mt-1 text-sm text-finance-muted">
        {active ? t('usageGuide.actsHere') : t('usageGuide.notActing')}
      </p>
      <p className="mt-3 text-xs text-finance-muted">
        {t('usageGuide.whoActs')}:{' '}
        <span className="text-finance-text">{roleList(t, stageRoles(stage))}</span>
      </p>

      {scope.length > 0 && active && (
        <div className="relative mt-4">
          <table aria-label={t('usageGuide.scopeLabel')} className="w-full border-collapse text-sm">
            <caption className="pb-2 text-left text-xs text-finance-muted">
              {t('usageGuide.scopeLabel')}
            </caption>
            <thead>
              <tr className="border-b border-finance-border text-left text-xs text-finance-muted">
                <th scope="col" className="py-2 pr-3 font-medium">
                  {t('usageGuide.scopeCommittee')}
                </th>
                <th scope="col" className="px-3 py-2 text-center font-medium">
                  {bands.below}
                </th>
                <th scope="col" className="px-3 py-2 text-center font-medium">
                  {bands.above}
                </th>
              </tr>
            </thead>
            <tbody>
              {(['operations', 'preparation'] as const).map((committee) => (
                <tr key={committee} className="border-b border-finance-border-soft">
                  <th scope="row" className="py-2 pr-3 text-left font-normal text-finance-text">
                    {t(`committee.${committee}`)}
                  </th>
                  {scope
                    .filter((c) => c.committee === committee)
                    .map((c) => (
                      <td
                        key={c.band}
                        data-allowed={String(c.allowed)}
                        className={cn(
                          'px-3 py-2 text-center',
                          c.allowed ? 'font-semibold text-finance-primary' : 'text-finance-muted'
                        )}
                      >
                        <span aria-hidden="true">{c.allowed ? '✓' : '–'}</span>
                        <span className="sr-only">
                          {c.allowed ? t('usageGuide.allowed') : t('usageGuide.notAllowed')}
                        </span>
                      </td>
                    ))}
                </tr>
              ))}
            </tbody>
          </table>
          {stage === 'approve' && (
            <p className="mt-2 text-xs text-finance-muted">{t('usageGuide.scopeUsdNote')}</p>
          )}
        </div>
      )}

      {active ? (
        <ol className="mt-4 space-y-2">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed text-finance-text">
              <span aria-hidden="true" className="w-4 shrink-0 tabular-nums text-finance-muted">
                {i + 1}
              </span>
              <span className="min-w-0 break-words">{step}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 text-sm leading-relaxed text-finance-text">
          {t(`usageGuide.stages.${stage}.requester`)}
        </p>
      )}

      {notes.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-finance-border-soft pt-4">
          {notes.map((note) => (
            <li key={note} className="text-sm leading-relaxed text-finance-body">
              {t(`usageGuide.notes.${note}`, {
                directors: roleList(t, directorRoles()),
                ...sharedNames(t),
                approvers: roleList(t, directorRequestApprovers())
              })}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {link && <TextLink to={link}>{t('usageGuide.goToScreen')}</TextLink>}
        <AskAiButton
          onClick={() =>
            onAsk(t(`usageGuide.stages.${stage}.ask`, { role: guideRoleName(t, role) }))
          }
        />
      </div>
    </div>
  )
}
