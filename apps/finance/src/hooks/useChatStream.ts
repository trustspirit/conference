import { useState, useCallback } from 'react'
import type { ChatMessage } from '../types/chat'
import { sendChatMessage } from '../services/chatApi'

const MAX_MESSAGES = 20

let messageIdCounter = 0
function nextId(): string {
  return `msg-${++messageIdCounter}-${Date.now()}`
}

export interface UseChatReturn {
  messages: ChatMessage[]
  sendMessage: (content: string) => void
  isLoading: boolean
  error: string | null
  isLimitReached: boolean
  clearMessages: () => void
}

interface ChatSession {
  id: number
  owner: string | null
  messages: ChatMessage[]
  isLoading: boolean
  error: string | null
}

const NO_MESSAGES: ChatMessage[] = []

let sessionCounter = 0
function newSession(owner: string | null): ChatSession {
  return { id: ++sessionCounter, owner, messages: [], isLoading: false, error: null }
}

/**
 * A conversation belongs to the signed-in user: when `owner` changes the history
 * is dropped, and a reply that arrives after the conversation was cleared or
 * handed to someone else is discarded instead of landing in the new one.
 */
export function useChat(owner: string | null, projectId: string | undefined): UseChatReturn {
  const [stored, setStored] = useState<ChatSession>(() => newSession(owner))
  const current = stored.owner === owner ? stored : null
  const messages = current?.messages ?? NO_MESSAGES
  const isLoading = current?.isLoading ?? false
  const error = current?.error ?? null
  const isLimitReached = messages.length >= MAX_MESSAGES

  const sendMessage = useCallback(
    async (content: string) => {
      const trimmed = content.trim()
      if (isLoading || !trimmed || isLimitReached) return

      const session = current ?? newSession(owner)
      const userMessage: ChatMessage = { id: nextId(), role: 'user', content: trimmed }
      const history = [...session.messages, userMessage]
      setStored({ ...session, messages: history, isLoading: true, error: null })

      const updateIfCurrent = (update: (s: ChatSession) => ChatSession) =>
        setStored((prev) => (prev.id === session.id ? update(prev) : prev))

      try {
        const reply = await sendChatMessage(
          history.map((m) => ({ role: m.role, content: m.content })),
          projectId
        )
        updateIfCurrent((s) => ({
          ...s,
          isLoading: false,
          messages: [...s.messages, { id: nextId(), role: 'assistant', content: reply }]
        }))
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'An error occurred'
        updateIfCurrent((s) => ({ ...s, isLoading: false, error: errorMsg }))
      }
    },
    [current, owner, isLoading, isLimitReached, projectId]
  )

  const clearMessages = useCallback(() => setStored(newSession(owner)), [owner])

  return { messages, sendMessage, isLoading, error, isLimitReached, clearMessages }
}
