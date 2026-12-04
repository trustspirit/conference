import { useEffect, useState } from 'react'
import { useMediaQuery } from './useMediaQuery'

const NON_TEXT_INPUTS = [
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'file',
  'range',
  'color',
  'image'
]

function isTextEntry(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  if (el instanceof HTMLTextAreaElement || el.isContentEditable) return true
  return el instanceof HTMLInputElement && !NON_TEXT_INPUTS.includes(el.type)
}

/** True while a text field has focus on a touch device, when the on-screen keyboard is up. */
export function useTouchTyping(): boolean {
  const coarse = useMediaQuery('(pointer: coarse)')
  const [typing, setTyping] = useState(false)

  useEffect(() => {
    if (!coarse) return
    const onIn = (e: FocusEvent) => setTyping(isTextEntry(e.target))
    const onOut = (e: FocusEvent) => setTyping(isTextEntry(e.relatedTarget))
    setTyping(isTextEntry(document.activeElement))
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
      setTyping(false)
    }
  }, [coarse])

  return typing
}
