import { functions } from '@conference/firebase'
import { httpsCallable } from 'firebase/functions'
import i18n from '../lib/i18n'
import type { ChatMessage } from '../types/chat'

interface AiChatResponse {
  reply: string
}

const aiChatFn = httpsCallable<
  {
    messages: { role: ChatMessage['role']; content: string }[]
    projectId?: string
    lang: 'ko' | 'en'
  },
  AiChatResponse
>(functions, 'aiChat')

export async function sendChatMessage(
  messages: { role: ChatMessage['role']; content: string }[],
  projectId?: string
): Promise<string> {
  const lang = i18n.language?.startsWith('en') ? 'en' : 'ko'
  const result = await aiChatFn({ messages, lang, ...(projectId ? { projectId } : {}) })
  return result.data.reply
}
