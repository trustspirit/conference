import {
  collection,
  getDocs,
  getCountFromServer,
  query,
  where,
  orderBy,
  QueryDocumentSnapshot
} from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions, SURVEY_RESPONSES_COLLECTION, convertTimestamp, Timestamp } from './firebase'
import type { SurveyResponse, RegistrationData, SurveyField } from '../types'

const extractParticipantFromFields = (
  data: Record<string, unknown>,
  fields: SurveyField[]
): Record<string, string> => {
  const participant: Record<string, string> = {}
  for (const field of fields) {
    // church_info → stake + ward
    if (field.type === 'church_info' && data[field.id]) {
      const info = data[field.id] as { stake?: string; ward?: string }
      const stake =
        info.stake === '__other__' || info.stake === '__non_member__' ? '' : info.stake || ''
      if (stake) participant.stake = stake
      if (info.ward) participant.ward = info.ward
      continue
    }
    if (field.participantField && data[field.id] !== undefined) {
      participant[field.participantField] = String(data[field.id] || '')
    }
  }
  return participant
}

const legacyParticipantData = (data: RegistrationData): Record<string, string> => ({
  name: data.name,
  email: data.email,
  phoneNumber: data.phoneNumber || '',
  gender: data.gender || '',
  age: data.age || '',
  stake: data.stake || '',
  ward: data.ward || ''
})

// ─── Public flows ─────────────────────────────────────────────────
//
// Visitors have no Firestore access to responses or participants: every
// public read and write goes through a Cloud Function, authorized by the
// survey's share token and (for edits) the registrant's personal code.

interface SubmitPayload {
  surveyId: string
  token: string | null
  data: Record<string, unknown>
  participantData: Record<string, string>
}

export interface OwnRegistration {
  personalCode: string
  data: Record<string, unknown>
}

const submitRegistrationFn = httpsCallable<
  SubmitPayload,
  { personalCode: string; responseId: string }
>(functions, 'submitRegistration')

const updateRegistrationFn = httpsCallable<
  SubmitPayload & { code: string },
  { personalCode: string }
>(functions, 'updateRegistration')

const getRegistrationFn = httpsCallable<
  { surveyId: string; token: string | null; code: string },
  OwnRegistration
>(functions, 'getRegistration')

const lookupByCodeFn = httpsCallable<
  { code: string },
  { surveyId: string; personalCode: string; shareToken: string }
>(functions, 'lookupByCode')

export const isFunctionsError = (err: unknown, code: string): boolean =>
  (err as { code?: string } | null)?.code === `functions/${code}`

/** Rate-limited code lookup. Resolves to null when the code is unknown; other errors propagate. */
export const lookupByCode = async (
  code: string
): Promise<{ surveyId: string; personalCode: string; shareToken: string } | null> => {
  try {
    const result = await lookupByCodeFn({ code })
    return result.data
  } catch (err) {
    if (isFunctionsError(err, 'not-found')) return null
    throw err
  }
}

/** Loads the registration behind a personal code. Resolves to null when the code is unknown. */
export const getOwnRegistration = async (
  surveyId: string,
  token: string | null,
  code: string
): Promise<OwnRegistration | null> => {
  try {
    const result = await getRegistrationFn({ surveyId, token, code })
    return result.data
  } catch (err) {
    if (isFunctionsError(err, 'not-found')) return null
    throw err
  }
}

export const submitRegistration = async (
  surveyId: string,
  token: string | null,
  data: RegistrationData
): Promise<{ personalCode: string; responseId: string }> => {
  const result = await submitRegistrationFn({
    surveyId,
    token,
    data: { ...data },
    participantData: legacyParticipantData(data)
  })
  return result.data
}

export const submitDynamicRegistration = async (
  surveyId: string,
  token: string | null,
  data: Record<string, unknown>,
  fields: SurveyField[]
): Promise<{ personalCode: string; responseId: string }> => {
  const result = await submitRegistrationFn({
    surveyId,
    token,
    data,
    participantData: extractParticipantFromFields(data, fields)
  })
  return result.data
}

export const updateRegistration = async (
  surveyId: string,
  token: string | null,
  code: string,
  data: RegistrationData
): Promise<void> => {
  await updateRegistrationFn({
    surveyId,
    token,
    code,
    data: { ...data },
    participantData: legacyParticipantData(data)
  })
}

export const updateDynamicRegistration = async (
  surveyId: string,
  token: string | null,
  code: string,
  data: Record<string, unknown>,
  fields: SurveyField[]
): Promise<void> => {
  await updateRegistrationFn({
    surveyId,
    token,
    code,
    data,
    participantData: extractParticipantFromFields(data, fields)
  })
}

// ─── Response document mapping helper ─────────────────────────────

const mapResponseDoc = (docSnap: QueryDocumentSnapshot): SurveyResponse => {
  const d = docSnap.data()
  return {
    id: docSnap.id,
    surveyId: d.surveyId,
    personalCode: d.personalCode,
    participantId: d.participantId,
    email: d.email,
    data: d.data,
    createdAt: convertTimestamp(d.createdAt),
    updatedAt: convertTimestamp(d.updatedAt)
  }
}

// ─── Admin reads (registration admins only, enforced by Firestore rules) ───

/** Responses created in the last `days` days, across all surveys. */
export const getRecentResponses = async (days: number): Promise<SurveyResponse[]> => {
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  since.setDate(since.getDate() - (days - 1))
  const q = query(
    collection(db, SURVEY_RESPONSES_COLLECTION),
    where('createdAt', '>=', Timestamp.fromDate(since)),
    orderBy('createdAt', 'desc')
  )
  const snapshot = await getDocs(q)
  return snapshot.docs.map(mapResponseDoc)
}

/** Response count per survey, without downloading the responses. */
export const getResponseCounts = async (surveyIds: string[]): Promise<Record<string, number>> => {
  const counts = await Promise.all(
    surveyIds.map(async (surveyId) => {
      const q = query(
        collection(db, SURVEY_RESPONSES_COLLECTION),
        where('surveyId', '==', surveyId)
      )
      const snapshot = await getCountFromServer(q)
      return [surveyId, snapshot.data().count] as const
    })
  )
  return Object.fromEntries(counts)
}

export const getResponsesBySurvey = async (surveyId: string): Promise<SurveyResponse[]> => {
  const q = query(
    collection(db, SURVEY_RESPONSES_COLLECTION),
    where('surveyId', '==', surveyId),
    orderBy('createdAt', 'desc')
  )
  const snapshot = await getDocs(q)
  return snapshot.docs.map(mapResponseDoc)
}
