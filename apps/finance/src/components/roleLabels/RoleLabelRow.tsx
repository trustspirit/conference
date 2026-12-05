import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Button, TextField } from 'trust-ui-react'
import { defaultRoleName, roleNameValues, type RoleKey } from '../../lib/roleNames'
import { screenName } from '../usageGuide/guideCopy'
import { roleSummary, type CommitteeScope } from './permissionSummary'
import { cn } from '../../lib/cn'

export type Lang = 'ko' | 'en'

/** Characters left before the limit at which the length counter appears. */
const COUNTER_FROM_REMAINING = 5

interface Props {
  roleKey: RoleKey
  /** UI language: picks which name heads the row. */
  lang: Lang
  names: Record<Lang, string>
  maxLength: number
  /** While a save runs: nothing can change under it. */
  disabled?: boolean
  onChange: (lang: Lang, value: string) => void
  onReset: () => void
}

export default function RoleLabelRow({
  roleKey,
  lang,
  names,
  maxLength,
  disabled = false,
  onChange,
  onReset
}: Props) {
  const { t } = useTranslation()
  const headingId = useId()
  const heading = names[lang].trim() || defaultRoleName(lang, roleKey)
  const changed = (l: Lang) => {
    const value = names[l].trim()
    return !!value && value !== defaultRoleName(l, roleKey)
  }
  const differs = changed('ko') || changed('en')

  const field = (l: Lang) => {
    const fallback = defaultRoleName(l, roleKey)
    const value = names[l]
    return (
      <TextField
        label={l === 'ko' ? t('roleLabels.nameKo') : t('roleLabels.nameEn')}
        lang={l}
        size="sm"
        fullWidth
        autoComplete="off"
        disabled={disabled}
        value={value}
        placeholder={fallback}
        // trust-ui shows a "n/20" counter whenever maxLength is set: only near the limit.
        maxLength={value.length >= maxLength - COUNTER_FROM_REMAINING ? maxLength : undefined}
        onChange={(e) => onChange(l, e.target.value.slice(0, maxLength))}
        helperText={changed(l) ? t('roleLabels.defaultIs', { name: fallback }) : undefined}
      />
    )
  }

  return (
    <li
      data-role={roleKey}
      aria-labelledby={headingId}
      className="grid gap-x-10 gap-y-4 py-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"
    >
      <div className="min-w-0">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <h2
            id={headingId}
            className="min-w-0 break-words text-base font-semibold text-finance-text"
          >
            {heading}
          </h2>
          {differs && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              disabled={disabled}
              aria-describedby={headingId}
            >
              {t('roleLabels.resetOne')}
            </Button>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="min-w-0">{field('ko')}</div>
          <div className="min-w-0">{field('en')}</div>
        </div>
      </div>
      <div className="min-w-0 lg:pt-1">
        {roleKey === 'super_admin' && (
          <p className="mb-2 text-sm text-finance-body">
            {t('roleLabels.superAdminSummary', roleNameValues(t))}
          </p>
        )}
        <PermissionSummary t={t} role={roleKey} heading={heading} />
      </div>
    </li>
  )
}

const committeeShort = (t: TFunction, c: CommitteeScope) =>
  t(`roleLabels.committeeShort.${c.committee}`)

function PermissionSummary({ t, role, heading }: { t: TFunction; role: RoleKey; heading: string }) {
  const summary = roleSummary(role)
  const term = 'pt-0.5 text-xs text-finance-muted'
  const desc = 'min-w-0 break-words text-sm text-finance-body'

  return (
    <dl
      aria-label={t('roleLabels.summaryLabel', { role: heading })}
      className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2"
    >
      <dt className={term}>{t('roleLabels.stages')}</dt>
      <dd className="min-w-0">
        <ul className="flex flex-wrap gap-1.5">
          {summary.stages.map(({ stage, active }) => (
            <li
              key={stage}
              data-stage={stage}
              data-active={String(active)}
              className={cn(
                'rounded-sm border px-2 py-0.5 text-xs',
                active
                  ? 'border-finance-primary bg-finance-primary-surface font-medium text-finance-primary'
                  : 'border-dashed border-finance-border text-finance-muted'
              )}
            >
              {t(`usageGuide.stages.${stage}.name`)}
              <span className="sr-only">
                {' '}
                {active ? t('usageGuide.allowed') : t('usageGuide.notAllowed')}
              </span>
            </li>
          ))}
        </ul>
      </dd>
      {summary.review.length > 0 && (
        <>
          <dt className={term}>{t('roleLabels.review')}</dt>
          <dd className={desc}>
            {summary.review.map((c) => committeeShort(t, c)).join(t('usageGuide.listSeparator'))}
          </dd>
        </>
      )}
      {summary.approve.length > 0 && (
        <>
          <dt className={term}>{t('roleLabels.approve')}</dt>
          <dd className={desc}>
            {summary.approve.map((c) => (
              <span key={c.committee} className="block">
                {t(c.limited ? 'roleLabels.scopeUpTo' : 'roleLabels.scopeAnyAmount', {
                  committee: committeeShort(t, c)
                })}
              </span>
            ))}
          </dd>
        </>
      )}
      <dt className={term}>{t('roleLabels.tools')}</dt>
      <dd className={desc}>
        {summary.screens.length > 0
          ? summary.screens.map((id) => screenName(t, id)).join(t('usageGuide.listSeparator'))
          : t('roleLabels.noExtraTools')}
      </dd>
    </dl>
  )
}
