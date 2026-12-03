import { useEffect, useRef, useCallback, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, IconButton } from 'trust-ui-react'
import type { UseChatReturn } from '../../hooks/useChatStream'
import { CloseIcon } from '../Icons'
import ChatMessage from './ChatMessage'
import ChatInput from './ChatInput'

interface Props {
  onClose: () => void
  chat: UseChatReturn
  fullScreen?: boolean
}

export default function ChatPanel({ onClose, chat, fullScreen }: Props) {
  const { t } = useTranslation()
  const { messages, sendMessage, isLoading, error, isLimitReached, clearMessages } = chat
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading, scrollToBottom])

  useEffect(() => {
    if (!fullScreen || !window.visualViewport) return
    const onResize = () => requestAnimationFrame(scrollToBottom)
    window.visualViewport.addEventListener('resize', onResize)
    return () => window.visualViewport?.removeEventListener('resize', onResize)
  }, [fullScreen, scrollToBottom])

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onClose()
  }

  return (
    <section
      aria-label={t('chat.title')}
      onKeyDown={handleKeyDown}
      className={
        fullScreen
          ? 'flex h-full w-full flex-col bg-white'
          : 'finance-panel flex h-[500px] max-h-[calc(100dvh-7rem)] w-[380px] flex-col overflow-hidden rounded-lg'
      }
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-finance-border py-1.5 pl-4 pr-1.5">
        <h2 className="text-sm font-semibold text-finance-text">{t('chat.title')}</h2>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={clearMessages}>
              {t('chat.newChat', '새 대화')}
            </Button>
          )}
          <IconButton
            shape="pill"
            label={t('common.close')}
            icon={<CloseIcon className="h-4 w-4" />}
            size="sm"
            onClick={onClose}
          />
        </div>
      </header>

      <div
        role="log"
        aria-live="polite"
        className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4"
      >
        <ChatMessage message={{ id: 'welcome', role: 'assistant', content: t('chat.welcome') }} />

        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {isLoading && <p className="text-xs text-finance-muted">{t('chat.thinking')}</p>}

        {error && (
          <p role="alert" className="text-xs text-finance-danger">
            {t('chat.error')}
          </p>
        )}

        {isLimitReached && (
          <div className="rounded-md border border-finance-border bg-finance-warning-bg px-3 py-2 text-xs text-finance-warning">
            <p>{t('chat.limitReached')}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={clearMessages}>
              {t('chat.newChat', '새 대화')}
            </Button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="shrink-0">
        <ChatInput
          onSend={sendMessage}
          disabled={isLimitReached}
          busy={isLoading}
          autoFocus={!fullScreen}
        />
      </div>
    </section>
  )
}
