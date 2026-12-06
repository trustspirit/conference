import { HttpsError, CallableRequest } from 'firebase-functions/v2/https'
import * as admin from 'firebase-admin'
import { ChatMessage } from './types'
import { OpenAIProvider } from './openaiProvider'
import { ClaudeProvider } from './claudeProvider'
import { getAiSettings, buildSystemPrompt } from './promptBuilder'
import { validateMessages, resolveChatRole, nextChatUsage } from './chatPolicy'
import { isSystemRole, type GuideRole } from '../shared/roles'
import { COLLECTIONS } from '../shared/collections'

interface ChatRequestData {
  messages: ChatMessage[]
  /** The project the user is working in; decides which role the answer is tailored to. */
  projectId?: string
  lang?: unknown
}

async function resolveUserRole(uid: string, projectId: unknown): Promise<GuideRole> {
  const db = admin.firestore()
  const userDoc = await db.doc(`${COLLECTIONS.users}/${uid}`).get()
  const systemRole = userDoc.data()?.systemRole

  let memberRoles: Record<string, unknown> | null = null
  if (typeof projectId === 'string' && projectId.length > 0 && !projectId.includes('/')) {
    const projDoc = await db.doc(`${COLLECTIONS.projects}/${projectId}`).get()
    // A selected conference is project context even without members: {} not null.
    memberRoles = (projDoc.data()?.memberRoles ?? {}) as Record<string, unknown>
  }
  return resolveChatRole(systemRole, memberRoles, uid)
}

async function assertAssignedToAProject(uid: string): Promise<void> {
  const data = (await admin.firestore().doc(`${COLLECTIONS.users}/${uid}`).get()).data()
  const systemRole = isSystemRole(data?.systemRole) ? data.systemRole : null
  if (systemRole === 'admin' || systemRole === 'super_admin') return
  if ((data?.assignedProjectCount ?? 0) > 0) return
  throw new HttpsError('permission-denied', 'Chat is available after conference assignment')
}

async function consumeRateLimit(uid: string): Promise<void> {
  const db = admin.firestore()
  const ref = db.doc(`${COLLECTIONS.aiChatUsage}/${uid}`)
  const allowed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const next = nextChatUsage(snap.data(), Date.now())
    if (!next) return false
    tx.set(ref, next)
    return true
  })
  if (!allowed) {
    throw new HttpsError('resource-exhausted', 'Too many chat requests. Please try again later.')
  }
}

export async function handleChat(
  request: CallableRequest<ChatRequestData>,
  secrets: { openaiApiKey: string; anthropicApiKey: string }
): Promise<{ reply: string }> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }

  const invalid = validateMessages(request.data?.messages)
  if (invalid) {
    throw new HttpsError('invalid-argument', invalid)
  }

  const settings = await getAiSettings()
  if (!settings.enabled) {
    throw new HttpsError('unavailable', 'AI chatbot is currently unavailable')
  }

  const uid = request.auth.uid
  await assertAssignedToAProject(uid)
  await consumeRateLimit(uid)

  const userRole = await resolveUserRole(uid, request.data.projectId)
  const lang = request.data.lang === 'en' ? 'en' : 'ko'
  const systemPrompt = await buildSystemPrompt(settings, userRole, lang)

  const provider =
    settings.provider === 'claude'
      ? new ClaudeProvider(secrets.anthropicApiKey)
      : new OpenAIProvider(secrets.openaiApiKey)

  const raw = await provider.chat({
    systemPrompt,
    messages: request.data.messages.map((m) => ({ role: m.role, content: m.content })),
    model: settings.model,
    temperature: settings.temperature,
    topP: settings.topP,
    maxTokens: settings.maxTokens
  })

  return { reply: raw.trim() }
}
