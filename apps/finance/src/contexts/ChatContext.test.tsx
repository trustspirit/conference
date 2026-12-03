import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { UseChatReturn } from '../hooks/useChatStream'
import { ChatProvider, useChatContext } from './ChatContext'

const { chatState } = vi.hoisted(() => ({
  chatState: { current: null as unknown as UseChatReturn }
}))

vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }))
vi.mock('./ProjectContext', () => ({ useProject: () => ({ currentProject: { id: 'p1' } }) }))
vi.mock('../hooks/useChatStream', () => ({ useChat: () => chatState.current }))

function makeChat(overrides: Partial<UseChatReturn> = {}): UseChatReturn {
  return {
    messages: [],
    sendMessage: vi.fn(),
    isLoading: false,
    error: null,
    isLimitReached: false,
    clearMessages: vi.fn(),
    ...overrides
  }
}

function Probe() {
  const { isOpen, askAssistant } = useChatContext()
  return (
    <div>
      <span data-testid="open">{String(isOpen)}</span>
      <button type="button" onClick={() => askAssistant('질문')}>
        ask
      </button>
    </div>
  )
}

function renderProbe() {
  render(
    <ChatProvider>
      <Probe />
    </ChatProvider>
  )
  fireEvent.click(screen.getByText('ask'))
}

describe('ChatContext askAssistant', () => {
  beforeEach(() => {
    chatState.current = makeChat()
  })

  it('opens the panel and sends the question', () => {
    renderProbe()
    expect(screen.getByTestId('open')).toHaveTextContent('true')
    expect(chatState.current.sendMessage).toHaveBeenCalledWith('질문')
  })

  it('sends again without clearing when the panel is already open', () => {
    renderProbe()
    fireEvent.click(screen.getByText('ask'))
    expect(screen.getByTestId('open')).toHaveTextContent('true')
    expect(chatState.current.sendMessage).toHaveBeenCalledTimes(2)
    expect(chatState.current.clearMessages).not.toHaveBeenCalled()
  })

  it('opens the panel but does not send while a reply is loading', () => {
    chatState.current = makeChat({ isLoading: true })
    renderProbe()
    expect(screen.getByTestId('open')).toHaveTextContent('true')
    expect(chatState.current.sendMessage).not.toHaveBeenCalled()
  })

  it('opens the panel but does not send when the message limit is reached', () => {
    chatState.current = makeChat({ isLimitReached: true })
    renderProbe()
    expect(screen.getByTestId('open')).toHaveTextContent('true')
    expect(chatState.current.sendMessage).not.toHaveBeenCalled()
  })
})
