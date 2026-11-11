import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Checkbox } from 'trust-ui-react'
import { getSurveyById } from '../services/surveys'
import {
  submitRegistration,
  getOwnRegistration,
  updateRegistration,
  submitDynamicRegistration,
  updateDynamicRegistration,
  isFunctionsError,
  type OwnRegistration
} from '../services/responses'
import Spinner from '../components/ui/Spinner'
import RegistrationForm from '../components/RegistrationForm'
import DynamicForm from '../components/form-renderer/DynamicForm'
import SurveyThemeProvider from '../components/ThemeProvider'
import FormHeader from '../components/form-renderer/FormHeader'
import FindCodeModal from '../components/FindCodeModal'
import type { Survey, RegistrationData } from '../types'

function RegisterPage(): React.ReactElement {
  const { t } = useTranslation()
  const { surveyId } = useParams<{ surveyId: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const editCode = searchParams.get('code')
  const token = searchParams.get('token')

  const [survey, setSurvey] = useState<Survey | null>(null)
  const [existingResponse, setExistingResponse] = useState<OwnRegistration | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showFindCode, setShowFindCode] = useState(false)
  const [consentAgreed, setConsentAgreed] = useState(false)

  useEffect(() => {
    const load = async () => {
      if (!surveyId) return
      try {
        const s = await getSurveyById(surveyId)
        if (!s || !s.isActive) {
          setError(t('register.error.surveyNotAvailable'))
          setLoading(false)
          return
        }
        if (s.shareToken && s.shareToken !== token) {
          setError(t('register.error.invalidToken'))
          setLoading(false)
          return
        }
        if (editCode) {
          // An edit link whose code cannot be loaded must not fall through to
          // a blank form: submitting that would register a second time.
          const resp = await getOwnRegistration(surveyId, token, editCode)
          if (!resp) {
            setError(t('register.error.invalidCode'))
            return
          }
          setExistingResponse(resp)
          if (resp.data?.consentAgreedAt) {
            setConsentAgreed(true)
          }
        }
        setSurvey(s)
      } catch (err) {
        setError(
          t(
            isFunctionsError(err, 'resource-exhausted')
              ? 'register.error.rateLimited'
              : 'register.error.failedLoad'
          )
        )
      } finally {
        setLoading(false)
      }
    }
    load()
    // t is intentionally omitted: a language switch must not reload the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surveyId, editCode, token])

  const successPath = (updated: boolean) => {
    const params = new URLSearchParams()
    if (token) params.set('token', token)
    if (updated) params.set('updated', 'true')
    return `/register/${surveyId}/success?${params.toString()}`
  }

  const submitErrorMessage = (err: unknown): string => {
    if (isFunctionsError(err, 'already-exists')) return t('register.error.alreadyRegistered')
    if (isFunctionsError(err, 'resource-exhausted')) return t('register.error.rateLimited')
    if (isFunctionsError(err, 'invalid-argument')) return t('register.error.invalidInput')
    if (isFunctionsError(err, 'not-found')) return t('register.error.surveyNotAvailable')
    return t('register.error.submissionFailed')
  }

  const handleLegacySubmit = async (data: RegistrationData) => {
    if (!surveyId || !consentAgreed) return
    setError(null)
    setSubmitting(true)
    const dataWithConsent = { ...data, consentAgreedAt: new Date().toISOString() }
    try {
      if (existingResponse) {
        await updateRegistration(surveyId, token, existingResponse.personalCode, dataWithConsent)
        sessionStorage.setItem('registrationCode', existingResponse.personalCode)
        navigate(successPath(true))
      } else {
        const result = await submitRegistration(surveyId, token, dataWithConsent)
        sessionStorage.setItem('registrationCode', result.personalCode)
        navigate(successPath(false))
      }
    } catch (err) {
      setError(submitErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleDynamicSubmit = async (data: Record<string, unknown>) => {
    if (!surveyId || !survey?.fields || !consentAgreed) return
    setError(null)
    setSubmitting(true)
    const dataWithConsent = { ...data, consentAgreedAt: new Date().toISOString() }
    try {
      if (existingResponse) {
        await updateDynamicRegistration(
          surveyId,
          token,
          existingResponse.personalCode,
          dataWithConsent,
          survey.fields
        )
        sessionStorage.setItem('registrationCode', existingResponse.personalCode)
        navigate(successPath(true))
      } else {
        const result = await submitDynamicRegistration(
          surveyId,
          token,
          dataWithConsent,
          survey.fields
        )
        sessionStorage.setItem('registrationCode', result.personalCode)
        navigate(successPath(false))
      }
    } catch (err) {
      setError(submitErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Spinner />

  if (error && !survey) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 max-w-md text-center">
          <p className="text-red-500 font-medium">{error}</p>
        </div>
      </div>
    )
  }

  const useDynamic = survey?.fields && survey.fields.length > 0

  return (
    <SurveyThemeProvider theme={survey?.theme}>
      <div className="min-h-screen bg-gray-100 sm:py-10 sm:px-4">
        <div className="max-w-2xl mx-auto sm:shadow-lg sm:rounded-xl overflow-hidden">
          <FormHeader
            title={survey?.title || ''}
            description={survey?.description}
            theme={survey?.theme}
          />

          {error && (
            <div className="mx-8 mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
              {error}
            </div>
          )}

          {!consentAgreed && (
            <div className="mx-8 mt-4 p-4 rounded-lg border border-amber-200 bg-amber-50 space-y-3">
              <p className="text-sm text-gray-700 leading-relaxed">{t('consent.agreement')}</p>
              <Checkbox
                checked={consentAgreed}
                onChange={(e) => setConsentAgreed(e.target.checked)}
                label={t('consent.checkboxLabel')}
              />
            </div>
          )}

          {useDynamic ? (
            <DynamicForm
              fields={survey!.fields!}
              initialData={existingResponse?.data as Record<string, unknown> | undefined}
              onSubmit={handleDynamicSubmit}
              isLoading={submitting}
              submitLabel={existingResponse ? t('register.update') : t('register.register')}
            />
          ) : (
            <div className="bg-white border border-gray-200 sm:rounded-b-xl p-8">
              <RegistrationForm
                initialData={existingResponse?.data as RegistrationData | undefined}
                onSubmit={handleLegacySubmit}
                isLoading={submitting}
                submitLabel={existingResponse ? t('register.update') : t('register.register')}
              />
            </div>
          )}

          {/* Find code link */}
          <div className="py-4 text-center">
            <button
              type="button"
              onClick={() => setShowFindCode(true)}
              className="text-sm text-gray-400 hover:text-primary transition-colors"
            >
              {t('register.findCode.link')}
            </button>
          </div>
        </div>
      </div>

      {showFindCode && surveyId && (
        <FindCodeModal surveyId={surveyId} onClose={() => setShowFindCode(false)} />
      )}
    </SurveyThemeProvider>
  )
}

export default RegisterPage
