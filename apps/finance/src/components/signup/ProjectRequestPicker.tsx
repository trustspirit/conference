import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Radio, RadioGroup, Skeleton, useToast } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import { usePublicProjects, useRequestProject } from '../../hooks/queries/useSignupRequest'
import { useGlobalSettings } from '../../hooks/queries/useSettings'
import { orderSignupProjects } from '../../lib/signupProjects'

interface Props {
  /** Called after a request is sent successfully. */
  onRequested?: () => void
}

/** Lets a pending account choose the one project it asks to join. */
export default function ProjectRequestPicker({ onRequested }: Props = {}) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser } = useAuth()
  const { data: projects, isLoading, isError } = usePublicProjects(!!appUser)
  const { data: settings } = useGlobalSettings()
  const requestProject = useRequestProject()

  const defaultProjectId = settings?.defaultProjectId || null
  const ordered = useMemo(
    () => orderSignupProjects(projects ?? [], defaultProjectId),
    [projects, defaultProjectId]
  )
  const requestedId = appUser?.requestedProjectId ?? null
  const requested = requestedId ? ordered.find((p) => p.id === requestedId) : undefined

  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  // Until the user touches the list: their current request, else the default project.
  const fallback = requested?.id ?? (ordered[0]?.id === defaultProjectId ? defaultProjectId : null)
  const selected = picked ?? fallback

  if (!appUser) return null

  if (isLoading) {
    return (
      <div data-testid="signup-projects-loading" aria-busy="true" className="mt-6 space-y-3">
        <Skeleton width="45%" height={14} />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 py-1">
            <Skeleton shape="circle" width={18} />
            <Skeleton width={i === 1 ? '50%' : '65%'} height={14} />
          </div>
        ))}
      </div>
    )
  }

  if (isError) {
    return (
      <p className="mt-6 text-sm leading-relaxed text-finance-danger">{t('awaiting.loadFailed')}</p>
    )
  }

  if (ordered.length === 0) {
    return (
      <p className="mt-6 text-sm leading-relaxed text-finance-muted">
        {t('awaiting.noPublicProjects')}
      </p>
    )
  }

  if (requested && !editing) {
    return (
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 text-sm font-medium text-finance-text">
          {t('awaiting.requestSent', { name: requested.name })}
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setPicked(requested.id)
            setEditing(true)
          }}
        >
          {t('awaiting.change')}
        </Button>
      </div>
    )
  }

  const send = () => {
    const target = ordered.find((p) => p.id === selected)
    if (!target) return
    requestProject.mutate(
      { uid: appUser.uid, projectId: target.id },
      {
        onSuccess: () => {
          toast({ variant: 'success', message: t('awaiting.requested', { name: target.name }) })
          setEditing(false)
          setPicked(null)
          onRequested?.()
        },
        onError: () => {
          toast({ variant: 'danger', message: t('awaiting.requestFailed') })
        }
      }
    )
  }

  return (
    <div className="mt-6">
      {requestedId && !requested && (
        <p className="mb-3 text-sm leading-relaxed text-finance-danger">
          {t('awaiting.requestUnavailable')}
        </p>
      )}
      {!requestedId && appUser.joinRequestDeclined && (
        <p className="mb-3 text-sm leading-relaxed text-finance-danger">
          {t('awaiting.requestDeclined')}
        </p>
      )}
      <p className="text-sm font-medium text-finance-text" aria-hidden="true">
        {t('awaiting.pickTitle')}
      </p>
      <div className="mt-2 flex flex-col">
        <RadioGroup
          name="signup-project"
          label={t('awaiting.pickTitle')}
          value={selected ?? ''}
          onChange={setPicked}
          direction="vertical"
          disabled={requestProject.isPending}
        >
          {/* One child only: the group's own gap (larger under pointer: coarse) would
              otherwise sit between our divided rows and make them uneven. */}
          <div data-testid="signup-project-rows" className="flex flex-col">
            {ordered.map((p) => (
              <div
                key={p.id}
                data-testid={`signup-project-${p.id}`}
                className="flex min-h-11 w-full items-center gap-2 border-b border-finance-border-soft py-2 last:border-b-0"
              >
                <div className="min-w-0">
                  <Radio value={p.id} label={p.name} />
                </div>
                {p.id === defaultProjectId && (
                  <div className="shrink-0">
                    <Badge variant="subtle" color="secondary" size="sm">
                      {t('awaiting.defaultBadge')}
                    </Badge>
                  </div>
                )}
              </div>
            ))}
          </div>
        </RadioGroup>
      </div>
      <div className="mt-4">
        <Button
          variant="primary"
          shape="pill"
          fullWidth
          onClick={send}
          disabled={!selected}
          loading={requestProject.isPending}
        >
          {t('awaiting.send')}
        </Button>
      </div>
    </div>
  )
}
