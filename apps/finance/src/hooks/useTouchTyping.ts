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

// A visual viewport this much shorter than the layout viewport means the keyboard is up.
const KEYBOARD_MIN_PX = 120

/** True while a text field has focus on a touch device and the on-screen keyboard is open. */
export function useTouchTyping(): boolean {
  const coarse = useMediaQuery('(pointer: coarse)')
  const [focused, setFocused] = useState(false)
  const [keyboard, setKeyboard] = useState(false)

  useEffect(() => {
    const vv = window.visualViewport
    if (!coarse || !vv) return
    const onIn = (e: FocusEvent) => setFocused(isTextEntry(e.target))
    const onOut = (e: FocusEvent) => setFocused(isTextEntry(e.relatedTarget))
    const onResize = () =>
      setKeyboard(document.documentElement.clientHeight - vv.height > KEYBOARD_MIN_PX)
    setFocused(isTextEntry(document.activeElement))
    onResize()
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    vv.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
      vv.removeEventListener('resize', onResize)
      setFocused(false)
      setKeyboard(false)
    }
  }, [coarse])

  return focused && keyboard
}
