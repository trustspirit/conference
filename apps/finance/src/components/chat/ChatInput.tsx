import { useState, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton, TextArea } from 'trust-ui-react'

interface Props {
  onSend: (message: string) => void
  disabled: boolean
  busy?: boolean
  autoFocus?: boolean
}

function SendIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
      <path d="M3.105 2.289a.75.75 0 00-.826.95l1.414 4.925A1.5 1.5 0 005.135 9.25h6.115a.75.75 0 010 1.5H5.135a1.5 1.5 0 00-1.442 1.086l-1.414 4.926a.75.75 0 00.826.95 28.896 28.896 0 0015.293-7.154.75.75 0 000-1.115A28.897 28.897 0 003.105 2.289z" />
    </svg>
  )
}

export default function ChatInput({ onSend, disabled, busy = false, autoFocus }: Props) {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const canSend = !disabled && !busy && value.trim() !== ''

  const handleSend = () => {
    if (!canSend) return
    onSend(value.trim())
    setValue('')
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter that commits a Korean IME syllable must not send the half-typed message.
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    handleSend()
  }

  return (
    <div className="finance-chat-input flex items-end gap-2 border-t border-finance-border px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <TextArea
          label={t('chat.placeholder')}
          hideLabel
          value={value}
          onValueChange={setValue}
          onKeyDown={handleKeyDown}
          placeholder={t('chat.placeholder')}
          disabled={disabled}
          rows={1}
          autoResize
          maxRows={4}
          autoFocus={autoFocus}
          size="sm"
          fullWidth
        />
      </div>
      <IconButton
        shape="pill"
        label={t('chat.send')}
        icon={<SendIcon />}
        variant="primary"
        size="md"
        onClick={handleSend}
        disabled={!canSend}
        loading={busy}
      />
    </div>
  )
}
