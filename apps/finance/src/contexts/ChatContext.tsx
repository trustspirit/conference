import { createContext, useContext, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { useProject } from './ProjectContext'
import { useChat, type UseChatReturn } from '../hooks/useChatStream'

interface ChatContextValue {
  chat: UseChatReturn
  isOpen: boolean
  setOpen: (open: boolean) => void
  /** Opens the chat panel and sends `question`, unless a reply is pending or the limit is hit. */
  askAssistant: (question: string) => void
}

const ChatContext = createContext<ChatContextValue | null>(null)

/**
 * Mounted once above the routes. Every page renders its own <Layout>, so chat
 * state kept inside the layout would be lost (and in-flight replies dropped) on
 * each navigation.
 */
export function ChatProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { currentProject } = useProject()
  const chat = useChat(user?.uid ?? null, currentProject?.id)
  const [isOpen, setOpen] = useState(false)
  const open = isOpen && user != null

  const askAssistant = (question: string) => {
    setOpen(true)
    if (!chat.isLoading && !chat.isLimitReached) chat.sendMessage(question)
  }

  return (
    <ChatContext.Provider value={{ chat, isOpen: open, setOpen, askAssistant }}>
      {children}
    </ChatContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChatContext() {
  const ctx = useContext(ChatContext)
  if (!ctx) throw new Error('useChatContext must be used within ChatProvider')
  return ctx
}
