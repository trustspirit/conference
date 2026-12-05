import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { IconButton } from 'trust-ui-react'
import ChatPanel from './ChatPanel'
import { useChatContext } from '../../contexts/ChatContext'
import { useTouchTyping } from '../../hooks/useTouchTyping'

// Match the nav's md (768px) collapse point so chat and nav switch to their
// mobile variants together.
function useIsMobile() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('resize', cb)
      return () => window.removeEventListener('resize', cb)
    },
    () => window.innerWidth < 768,
    () => false
  )
}

function ChatBubbleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M4.848 2.771A49.144 49.144 0 0112 2.25c2.43 0 4.817.178 7.152.52 1.978.292 3.348 2.024 3.348 3.97v6.02c0 1.946-1.37 3.678-3.348 3.97a48.901 48.901 0 01-3.476.383.39.39 0 00-.297.17l-2.755 4.133a.75.75 0 01-1.248 0l-2.755-4.133a.39.39 0 00-.297-.17 48.9 48.9 0 01-3.476-.384c-1.978-.29-3.348-2.024-3.348-3.97V6.741c0-1.946 1.37-3.68 3.348-3.97z"
        clipRule="evenodd"
      />
    </svg>
  )
}

function useMobileViewportLock(
  active: boolean,
  overlayRef: React.RefObject<HTMLDivElement | null>
) {
  useEffect(() => {
    if (!active) return
    const vv = window.visualViewport
    const el = overlayRef.current
    if (!vv || !el) return

    // Pin the overlay to the visual viewport so the on-screen keyboard does not
    // push the input off screen on iOS.
    const sync = () => {
      el.style.top = `${vv.offsetTop}px`
      el.style.height = `${vv.height}px`
    }
    sync()
    vv.addEventListener('resize', sync)
    vv.addEventListener('scroll', sync)

    // Block background scrolling; only scrollable regions inside the panel move.
    const onTouchMove = (e: TouchEvent) => {
      let node = e.target as HTMLElement | null
      while (node && node !== el) {
        if (node.scrollHeight > node.clientHeight && node.classList.contains('overflow-y-auto'))
          return
        node = node.parentElement
      }
      e.preventDefault()
    }
    document.addEventListener('touchmove', onTouchMove, { passive: false })

    return () => {
      vv.removeEventListener('resize', sync)
      vv.removeEventListener('scroll', sync)
      document.removeEventListener('touchmove', onTouchMove)
    }
  }, [active, overlayRef])
}

export default function FloatingChatButton() {
  const { t } = useTranslation()
  const { chat, isOpen, setOpen } = useChatContext()
  const isMobile = useIsMobile()
  const typing = useTouchTyping()
  const overlayRef = useRef<HTMLDivElement>(null)
  const restoreFocusRef = useRef(false)

  useMobileViewportLock(isOpen && isMobile, overlayRef)

  const close = () => {
    restoreFocusRef.current = true
    setOpen(false)
  }

  const focusAfterClose = (button: HTMLButtonElement | null) => {
    if (button && restoreFocusRef.current) {
      restoreFocusRef.current = false
      button.focus()
    }
  }

  return (
    <>
      {isOpen &&
        isMobile &&
        createPortal(
          <div
            ref={overlayRef}
            className="fixed left-0 right-0 z-[9999] bg-white"
            style={{ top: 0, height: '100%' }}
          >
            <ChatPanel onClose={close} chat={chat} fullScreen />
          </div>,
          document.body
        )}
      <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 print:hidden sm:bottom-6 sm:right-6">
        {isOpen && !isMobile && (
          <div className="chat-panel-enter absolute bottom-0 right-0">
            <ChatPanel onClose={close} chat={chat} />
          </div>
        )}
        {/* Hidden while touch-typing, where iOS would float it over the field. */}
        {!isOpen && !typing && (
          <IconButton
            shape="pill"
            ref={focusAfterClose}
            label={t('chat.title')}
            tooltip
            icon={<ChatBubbleIcon />}
            variant="primary"
            size="lg"
            className="shadow-md"
            onClick={() => setOpen(true)}
          />
        )}
      </div>
    </>
  )
}
