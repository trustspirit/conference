import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { defineSecret } from 'firebase-functions/params'
import * as admin from 'firebase-admin'
import * as nodemailer from 'nodemailer'
import * as crypto from 'crypto'

admin.initializeApp()
const db = admin.firestore()

const gmailEmail = defineSecret('GMAIL_EMAIL')
const gmailAppPassword = defineSecret('GMAIL_APP_PASSWORD')

// ─── Tunable limits ───────────────────────────────────────────────
//
// Per-IP limits are deliberately loose: a whole congregation registering from
// one church Wi-Fi shares a single IP. Abuse of the mail sender is bounded by
// the per-recipient limit instead, and duplicate registrations by the
// one-registration-per-email-per-survey check in submitRegistration.
// cooldownMs: 0 disables the cooldown.

interface RateLimitConfig {
  prefix: string
  maxPerDay: number
  cooldownMs: number
}

const LIMITS = {
  rateLimits: {
    /** New registrations and edits, per IP. */
    submitPerIp: { prefix: 'submit', maxPerDay: 300, cooldownMs: 0 },
    /** Personal-code lookups (home page lookup + loading a registration to edit), per IP. */
    lookupPerIp: { prefix: 'lookup', maxPerDay: 300, cooldownMs: 0 },
    /** "Send me my code" requests, per IP. */
    emailPerIp: { prefix: 'email', maxPerDay: 50, cooldownMs: 0 },
    /** "Send me my code" mails, per recipient address. */
    emailPerRecipient: { prefix: 'email_to', maxPerDay: 5, cooldownMs: 60_000 }
  },
  /** Max codes listed in one "find my code" mail (one per survey registration). */
  maxCodesPerEmail: 5,
  maxNameLength: 100,
  maxEmailLength: 200,
  /** participantData: number of keys, key length, value length. */
  maxParticipantFields: 30,
  maxParticipantKeyLength: 50,
  maxParticipantValueLength: 500,
  /** Serialized size of the submitted form data. */
  maxDataBytes: 100_000,
  /** Firestore allows 500 writes per batch. */
  deleteBatchSize: 400
} as const satisfies Record<string, unknown> & {
  rateLimits: Record<string, RateLimitConfig>
}

const SURVEYS = 'surveys'
const SURVEY_RESPONSES = 'survey_responses'
const PARTICIPANTS = 'participants'
const REGISTRATION_ADMINS = 'registration_admins'
const USERS = 'users'
const RATE_LIMIT_COLLECTION = 'rate_limits'

// ─── Helpers ──────────────────────────────────────────────────────

function sanitizeForEmail(str: string): string {
  return str
    .replace(/[\r\n"<>]/g, '')
    .trim()
    .substring(0, 100)
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function requireIp(request: { rawRequest: { ip?: string } }): string {
  const ip = request.rawRequest.ip
  if (!ip) {
    throw new HttpsError('internal', 'Unable to determine request origin.')
  }
  return ip
}

function generatePersonalCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.randomBytes(8)
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

function generateSearchKeys(name: string, email: string): string[] {
  const keys: string[] = []
  const normalized = name.toLowerCase().trim()
  for (let i = 1; i <= normalized.length; i++) {
    keys.push(normalized.substring(0, i))
  }
  if (email) {
    const emailLower = email.toLowerCase().trim()
    for (let i = 1; i <= emailLower.length; i++) {
      keys.push(emailLower.substring(0, i))
    }
  }
  return keys
}

function normalizeEmail(email: string): string {
  return email.toLowerCase().trim()
}

const EMAIL_PATTERN = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/

function isValidEmail(email: string): boolean {
  return email.length <= LIMITS.maxEmailLength && EMAIL_PATTERN.test(email)
}

function requireString(value: unknown, name: string, maxLength = 200): string {
  if (typeof value !== 'string' || !value || value.length > maxLength) {
    throw new HttpsError('invalid-argument', `${name} is required`)
  }
  return value
}

function requireEmailArg(value: unknown): string {
  const email = normalizeEmail(requireString(value, 'email', LIMITS.maxEmailLength))
  if (!isValidEmail(email)) {
    throw new HttpsError('invalid-argument', 'A valid email is required')
  }
  return email
}

function normalizeCode(value: unknown): string {
  if (typeof value !== 'string') {
    throw new HttpsError('invalid-argument', 'Valid 8-character code required')
  }
  const code = value.toUpperCase().trim()
  if (code.length !== 8) {
    throw new HttpsError('invalid-argument', 'Valid 8-character code required')
  }
  return code
}

function hashKey(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

// ─── Rate Limiting ────────────────────────────────────────────────

async function checkRateLimit(key: string, config: RateLimitConfig): Promise<void> {
  const docRef = db.collection(RATE_LIMIT_COLLECTION).doc(`${config.prefix}_${key}`)

  // Read-check-increment must be one transaction, otherwise parallel requests
  // all read the same count and all pass.
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef)
    const now = Date.now()
    const today = new Date(now).toISOString().slice(0, 10)

    const data = snap.data()
    const lastAt = data?.lastSentAt instanceof admin.firestore.Timestamp ? data.lastSentAt : null
    const count = data?.day === today && typeof data.dailyCount === 'number' ? data.dailyCount : 0

    if (lastAt && config.cooldownMs > 0 && now - lastAt.toMillis() < config.cooldownMs) {
      const waitSec = Math.ceil((config.cooldownMs - (now - lastAt.toMillis())) / 1000)
      throw new HttpsError(
        'resource-exhausted',
        `Please wait ${waitSec} seconds before requesting again.`
      )
    }

    if (count >= config.maxPerDay) {
      throw new HttpsError('resource-exhausted', 'Daily limit reached. Please try again tomorrow.')
    }

    tx.set(docRef, {
      lastSentAt: admin.firestore.Timestamp.fromMillis(now),
      day: today,
      dailyCount: count + 1
    })
  })
}

// ─── Survey / registration helpers ────────────────────────────────

interface SurveyFieldDoc {
  id?: unknown
  type?: unknown
  required?: unknown
}

interface SurveyDoc {
  title: string
  fields: SurveyFieldDoc[]
}

/** Loads a survey that is open for public use and checks the share token. */
async function loadOpenSurvey(surveyId: string, token: unknown): Promise<SurveyDoc> {
  const snap = await db.collection(SURVEYS).doc(surveyId).get()
  const data = snap.data()
  // A missing isActive means active, matching how the client maps survey docs.
  if (!snap.exists || !data || data.isActive === false) {
    throw new HttpsError('not-found', 'Survey not found or inactive')
  }
  if (data.shareToken && data.shareToken !== token) {
    throw new HttpsError('permission-denied', 'Invalid or missing access token')
  }
  return {
    title: typeof data.title === 'string' && data.title ? data.title : 'Registration',
    fields: Array.isArray(data.fields) ? (data.fields as SurveyFieldDoc[]) : []
  }
}

function isEmptyAnswer(value: unknown): boolean {
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'object' && value !== null) return Object.keys(value).length === 0
  return value === '' || value === undefined || value === null
}

function validateFormData(value: unknown, survey: SurveyDoc): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'data must be an object')
  }
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > LIMITS.maxDataBytes) {
    throw new HttpsError('invalid-argument', 'data is too large')
  }
  const data = value as Record<string, unknown>
  // Same rule the form uses to enable its submit button.
  for (const field of survey.fields) {
    if (field.required !== true || field.type === 'section' || typeof field.id !== 'string') {
      continue
    }
    if (isEmptyAnswer(data[field.id])) {
      throw new HttpsError('invalid-argument', 'A required answer is missing')
    }
  }
  return data
}

interface ParticipantInput {
  name: string
  email: string
  fields: Record<string, string>
}

function validateParticipantData(value: unknown, survey: SurveyDoc): ParticipantInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'participantData must be an object')
  }
  const entries = Object.entries(value as Record<string, unknown>)
  if (entries.length > LIMITS.maxParticipantFields) {
    throw new HttpsError('invalid-argument', 'participantData has too many fields')
  }
  const fields: Record<string, string> = {}
  for (const [key, raw] of entries) {
    if (
      !key ||
      key.length > LIMITS.maxParticipantKeyLength ||
      typeof raw !== 'string' ||
      raw.length > LIMITS.maxParticipantValueLength
    ) {
      throw new HttpsError('invalid-argument', 'participantData contains an invalid field')
    }
    fields[key] = raw
  }

  const name = (fields.name || '').trim()
  const email = normalizeEmail(fields.email || '')
  if (name.length > LIMITS.maxNameLength) {
    throw new HttpsError('invalid-argument', 'name is too long')
  }
  if (email && !isValidEmail(email)) {
    throw new HttpsError('invalid-argument', 'A valid email is required')
  }
  // The built-in form (surveys without custom fields) always asks for both.
  if (survey.fields.length === 0 && (!name || !email)) {
    throw new HttpsError('invalid-argument', 'name and email are required')
  }
  return { name, email, fields }
}

const KNOWN_PARTICIPANT_FIELDS = [
  'name',
  'email',
  'phoneNumber',
  'gender',
  'age',
  'stake',
  'ward'
] as const

function extraParticipantMetadata(fields: Record<string, string>): Record<string, string> {
  const metadata: Record<string, string> = {}
  for (const [key, value] of Object.entries(fields)) {
    if (!(KNOWN_PARTICIPANT_FIELDS as readonly string[]).includes(key) && value) {
      metadata[key] = value
    }
  }
  return metadata
}

function participantProfile(input: ParticipantInput) {
  return {
    name: input.name,
    email: input.email,
    phoneNumber: input.fields.phoneNumber || '',
    gender: input.fields.gender || '',
    age: input.fields.age || '',
    stake: input.fields.stake || '',
    ward: input.fields.ward || '',
    searchKeys: generateSearchKeys(input.name, input.email)
  }
}

function responsesByEmail(surveyId: string, email: string) {
  return db
    .collection(SURVEY_RESPONSES)
    .where('surveyId', '==', surveyId)
    .where('email', '==', email)
    .limit(2)
}

function responseByCode(surveyId: string, code: string) {
  return db
    .collection(SURVEY_RESPONSES)
    .where('surveyId', '==', surveyId)
    .where('personalCode', '==', code)
    .limit(1)
}

async function requireRegistrationAdmin(request: CallableRequest): Promise<void> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be authenticated')
  }
  const { email, email_verified: emailVerified } = request.auth.token
  if (email && emailVerified && !email.includes('/')) {
    const adminSnap = await db.collection(REGISTRATION_ADMINS).doc(email.toLowerCase()).get()
    if (adminSnap.exists) return
  }
  const userSnap = await db.collection(USERS).doc(request.auth.uid).get()
  if (userSnap.data()?.role === 'admin') return
  throw new HttpsError('permission-denied', 'Only registration admins can do this')
}

// ─── Personal code mail ───────────────────────────────────────────

interface CodeEntry {
  title: string
  code: string
}

async function sendCodeEmail(to: string, entries: CodeEntry[]): Promise<void> {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: gmailEmail.value(),
      pass: gmailAppPassword.value()
    }
  })

  const senderName = sanitizeForEmail(entries[0].title)
  const subject =
    entries.length === 1 ? `Your Personal Code - ${senderName}` : 'Your Personal Codes'

  const blocks = entries
    .map(
      (entry) => `
          <h2 style="color: #111; margin-bottom: 8px;">${escapeHtml(entry.title)}</h2>
          <div style="background: #f0f4ff; border: 1px solid #dbeafe; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px;">
            <p style="color: #1e40af; font-size: 13px; margin: 0 0 8px;">Personal Code</p>
            <p style="font-size: 32px; font-weight: bold; font-family: monospace; letter-spacing: 4px; color: #111; margin: 0;">${escapeHtml(entry.code)}</p>
          </div>`
    )
    .join('')

  await transporter.sendMail({
    from: `"${senderName}" <${gmailEmail.value()}>`,
    to,
    subject,
    html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px;">
          <p style="color: #666; font-size: 14px; margin-bottom: 24px;">Your personal code is below. Use it to view or edit your registration.</p>
          ${blocks}
          <p style="color: #999; font-size: 12px;">This is an automated message. Please do not reply.</p>
        </div>
      `
  })
}

async function surveyTitle(surveyId: string): Promise<string> {
  const snap = await db.collection(SURVEYS).doc(surveyId).get()
  const title = snap.data()?.title
  return typeof title === 'string' && title ? title : 'Registration'
}

async function checkEmailRateLimits(ip: string, email: string): Promise<void> {
  await checkRateLimit(ip, LIMITS.rateLimits.emailPerIp)
  await checkRateLimit(hashKey(email), LIMITS.rateLimits.emailPerRecipient)
}

// ─── sendPersonalCode ─────────────────────────────────────────────

export const sendPersonalCode = onCall(
  { invoker: 'public', secrets: [gmailEmail, gmailAppPassword] },
  async (request) => {
    const payload = (request.data ?? {}) as { email?: unknown; surveyId?: unknown }
    const email = requireEmailArg(payload.email)
    const surveyId = requireString(payload.surveyId, 'surveyId')

    await checkEmailRateLimits(requireIp(request), email)

    let personalCode: string | null = null
    const snapshot = await responsesByEmail(surveyId, email).get()
    if (!snapshot.empty) {
      personalCode = snapshot.docs[0].data().personalCode as string
    } else {
      // Registrations created before emails were normalized on write may be
      // stored in mixed case, which an equality query cannot match.
      const legacy = await db
        .collection(SURVEY_RESPONSES)
        .where('surveyId', '==', surveyId)
        .select('email', 'personalCode')
        .get()
      const match = legacy.docs.find((d) => {
        const stored = d.data().email
        return typeof stored === 'string' && normalizeEmail(stored) === email
      })
      if (match) personalCode = match.data().personalCode as string
    }

    // Always report success so the response does not reveal whether an
    // address is registered.
    if (personalCode) {
      await sendCodeEmail(email, [{ title: await surveyTitle(surveyId), code: personalCode }])
    }

    return { success: true }
  }
)

// ─── lookupByCode ─────────────────────────────────────────────────

export const lookupByCode = onCall({ invoker: 'public' }, async (request) => {
  const payload = (request.data ?? {}) as { code?: unknown }
  const code = normalizeCode(payload.code)

  await checkRateLimit(requireIp(request), LIMITS.rateLimits.lookupPerIp)

  const snapshot = await db
    .collection(SURVEY_RESPONSES)
    .where('personalCode', '==', code)
    .limit(1)
    .get()

  if (snapshot.empty) {
    throw new HttpsError('not-found', 'Code not found')
  }

  const data = snapshot.docs[0].data()
  const surveyId = data.surveyId as string
  const surveySnap = await db.collection(SURVEYS).doc(surveyId).get()

  // The share token is returned so the client can build a working edit link;
  // the caller already proved they hold a personal code for this survey.
  return {
    surveyId,
    personalCode: data.personalCode as string,
    shareToken: (surveySnap.data()?.shareToken as string | undefined) || ''
  }
})

// ─── findCodeByEmail ──────────────────────────────────────────────

export const findCodeByEmail = onCall(
  { invoker: 'public', secrets: [gmailEmail, gmailAppPassword] },
  async (request) => {
    const payload = (request.data ?? {}) as { email?: unknown }
    const email = requireEmailArg(payload.email)
    const rawEmail = (payload.email as string).trim()

    await checkEmailRateLimits(requireIp(request), email)

    const byEmail = (value: string) =>
      db
        .collection(SURVEY_RESPONSES)
        .where('email', '==', value)
        .limit(LIMITS.maxCodesPerEmail)
        .get()

    let snapshot = await byEmail(email)
    // Legacy rows stored exactly as typed: retry with the caller's own casing.
    if (snapshot.empty && rawEmail !== email) {
      snapshot = await byEmail(rawEmail)
    }

    // Return success even if not found — don't leak whether email exists
    if (snapshot.empty) {
      return { success: true }
    }

    const entries: CodeEntry[] = []
    for (const doc of snapshot.docs) {
      const data = doc.data()
      entries.push({
        title: await surveyTitle(data.surveyId as string),
        code: data.personalCode as string
      })
    }

    await sendCodeEmail(email, entries)

    return { success: true }
  }
)

// ─── submitRegistration ───────────────────────────────────────────

export const submitRegistration = onCall({ invoker: 'public' }, async (request) => {
  const payload = (request.data ?? {}) as {
    surveyId?: unknown
    token?: unknown
    data?: unknown
    participantData?: unknown
  }
  const surveyId = requireString(payload.surveyId, 'surveyId')
  const survey = await loadOpenSurvey(surveyId, payload.token)
  const data = validateFormData(payload.data, survey)
  const participant = validateParticipantData(payload.participantData, survey)

  await checkRateLimit(requireIp(request), LIMITS.rateLimits.submitPerIp)

  const personalCode = generatePersonalCode()
  const participantRef = db.collection(PARTICIPANTS).doc()
  const responseRef = db.collection(SURVEY_RESPONSES).doc()

  await db.runTransaction(async (tx) => {
    // One registration per email per survey. Surveys without an email
    // question have nothing to key on, so they are not deduplicated.
    if (participant.email) {
      const existing = await tx.get(responsesByEmail(surveyId, participant.email))
      if (!existing.empty) {
        throw new HttpsError('already-exists', 'This email is already registered for this survey')
      }
    }

    const now = admin.firestore.Timestamp.now()
    tx.set(participantRef, {
      ...participantProfile(participant),
      groupId: '',
      groupName: '',
      roomId: '',
      roomNumber: '',
      checkIns: [],
      createdAt: now,
      updatedAt: now,
      metadata: {
        ...extraParticipantMetadata(participant.fields),
        registrationSurveyId: surveyId,
        personalCode
      }
    })
    tx.set(responseRef, {
      surveyId,
      personalCode,
      participantId: participantRef.id,
      email: participant.email,
      data,
      createdAt: now,
      updatedAt: now
    })
  })

  return {
    personalCode,
    responseId: responseRef.id
  }
})

// ─── getRegistration (load own registration for editing) ──────────

export const getRegistration = onCall({ invoker: 'public' }, async (request) => {
  const payload = (request.data ?? {}) as { surveyId?: unknown; token?: unknown; code?: unknown }
  const surveyId = requireString(payload.surveyId, 'surveyId')
  const code = normalizeCode(payload.code)
  await loadOpenSurvey(surveyId, payload.token)

  await checkRateLimit(requireIp(request), LIMITS.rateLimits.lookupPerIp)

  const snapshot = await responseByCode(surveyId, code).get()
  if (snapshot.empty) {
    throw new HttpsError('not-found', 'Code not found')
  }

  const data = snapshot.docs[0].data()
  return {
    personalCode: data.personalCode as string,
    data: (data.data as Record<string, unknown> | undefined) ?? {}
  }
})

// ─── updateRegistration (edit own registration) ───────────────────

export const updateRegistration = onCall({ invoker: 'public' }, async (request) => {
  const payload = (request.data ?? {}) as {
    surveyId?: unknown
    token?: unknown
    code?: unknown
    data?: unknown
    participantData?: unknown
  }
  const surveyId = requireString(payload.surveyId, 'surveyId')
  const code = normalizeCode(payload.code)
  const survey = await loadOpenSurvey(surveyId, payload.token)
  const data = validateFormData(payload.data, survey)
  const participant = validateParticipantData(payload.participantData, survey)

  await checkRateLimit(requireIp(request), LIMITS.rateLimits.submitPerIp)

  await db.runTransaction(async (tx) => {
    const found = await tx.get(responseByCode(surveyId, code))
    if (found.empty) {
      throw new HttpsError('not-found', 'Code not found')
    }
    const responseDoc = found.docs[0]

    if (participant.email) {
      const sameEmail = await tx.get(responsesByEmail(surveyId, participant.email))
      if (sameEmail.docs.some((d) => d.id !== responseDoc.id)) {
        throw new HttpsError('already-exists', 'This email is already registered for this survey')
      }
    }

    const participantId = responseDoc.data().participantId
    const participantRef =
      typeof participantId === 'string' && participantId
        ? db.collection(PARTICIPANTS).doc(participantId)
        : null
    const participantSnap = participantRef ? await tx.get(participantRef) : null

    const now = admin.firestore.Timestamp.now()
    tx.update(responseDoc.ref, { data, email: participant.email, updatedAt: now })

    // The participant may have been removed in the check-in app; the
    // registration itself is still editable.
    if (participantRef && participantSnap?.exists) {
      tx.update(participantRef, {
        ...participantProfile(participant),
        updatedAt: now,
        metadata: {
          ...((participantSnap.data()?.metadata as Record<string, string> | undefined) ?? {}),
          ...extraParticipantMetadata(participant.fields),
          registrationSurveyId: surveyId,
          personalCode: code
        }
      })
    }
  })

  return { personalCode: code }
})

// ─── deleteSurvey (admin: survey + all of its responses) ──────────

export const deleteSurvey = onCall({ invoker: 'public' }, async (request) => {
  await requireRegistrationAdmin(request)

  const payload = (request.data ?? {}) as { surveyId?: unknown }
  const surveyId = requireString(payload.surveyId, 'surveyId')

  // Participants are left alone on purpose: they belong to the check-in app
  // and may already carry check-in, group and room data.
  let deletedResponses = 0
  for (;;) {
    const snapshot = await db
      .collection(SURVEY_RESPONSES)
      .where('surveyId', '==', surveyId)
      .limit(LIMITS.deleteBatchSize)
      .get()
    if (snapshot.empty) break

    const batch = db.batch()
    snapshot.docs.forEach((doc) => batch.delete(doc.ref))
    await batch.commit()
    deletedResponses += snapshot.size
  }

  await db.collection(SURVEYS).doc(surveyId).delete()

  return { deletedResponses }
})
