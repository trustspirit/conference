import { ChatMessage } from './types'
import { resolveProjectRole } from '../lib/projectRole'
import { isProjectRole, isSystemRole, type GuideRole } from '../shared/roles'

export const MAX_MESSAGES = 20
export const MAX_CHARS_PER_MESSAGE = 2000

/** Per-user ceiling on chat calls; every call is a paid LLM request. */
export const RATE_LIMIT_MAX_CALLS = 40
export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000

/**
 * Returns the reason the payload is unusable, or null when it is a well-formed
 * conversation. `content` must be a plain string: anything else would be forwarded
 * to the provider as structured content blocks.
 */
export function validateMessages(messages: unknown): string | null {
  if (!Array.isArray(messages) || messages.length === 0) return 'messages must be a non-empty array'
  if (messages.length > MAX_MESSAGES) return `messages exceeds maximum of ${MAX_MESSAGES}`

  for (const msg of messages as Partial<ChatMessage>[]) {
    if (!msg || typeof msg !== 'object') return 'each message must have role and content'
    if (msg.role !== 'user' && msg.role !== 'assistant') {
      return 'message role must be user or assistant'
    }
    if (typeof msg.content !== 'string' || msg.content.length === 0) {
      return 'message content must be a non-empty string'
    }
    if (msg.content.length > MAX_CHARS_PER_MESSAGE) {
      return `message content exceeds maximum of ${MAX_CHARS_PER_MESSAGE} characters`
    }
  }

  if ((messages[messages.length - 1] as ChatMessage).role !== 'user') {
    return 'the last message must be from the user'
  }
  return null
}

/**
 * The role the prompt is tailored to. Access in this app is granted per project
 * (`memberRoles`), so inside a conference the role is resolved by the same rule as
 * the security rules (resolveProjectRole): super_admin everywhere and a system
 * admin in their own conferences act as admin, but keep their own prompt
 * ('super_admin' / 'system_admin') so it can tell them apart from a conference
 * admin; a system admin outside the conference gets the plain prompt.
 * `memberRoles` null/undefined means no conference is selected: a system admin
 * then keeps the system admin prompt (they create conferences and manage
 * accounts without belonging to one).
 */
export function resolveChatRole(
  systemRole: unknown,
  memberRoles: Record<string, unknown> | null | undefined,
  uid: string
): GuideRole {
  const sys = isSystemRole(systemRole) ? systemRole : null
  if (sys === 'super_admin') return 'super_admin'
  if (memberRoles == null) return sys === 'admin' ? 'system_admin' : 'user'
  const role = resolveProjectRole(sys, memberRoles, uid)
  if (role === 'admin' && sys === 'admin') return 'system_admin'
  return isProjectRole(role) ? role : 'user'
}

export interface ChatUsage {
  windowStart: number
  count: number
}

/** Fixed-window counter. Returns the usage to store, or null when the call is over the limit. */
export function nextChatUsage(prev: Partial<ChatUsage> | undefined, now: number): ChatUsage | null {
  const windowStart = typeof prev?.windowStart === 'number' ? prev.windowStart : 0
  const count = typeof prev?.count === 'number' ? prev.count : 0
  if (now - windowStart >= RATE_LIMIT_WINDOW_MS) return { windowStart: now, count: 1 }
  if (count >= RATE_LIMIT_MAX_CALLS) return null
  return { windowStart, count: count + 1 }
}
