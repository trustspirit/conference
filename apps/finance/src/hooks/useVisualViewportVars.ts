import { useEffect } from 'react'
import { useMediaQuery } from './useMediaQuery'

/** Mirrors the visual viewport into --vv-top/--vv-bottom/--vv-height on touch devices. */
export function useVisualViewportVars() {
  const coarse = useMediaQuery('(pointer: coarse)')
  useEffect(() => {
    const vv = window.visualViewport
    if (!coarse || !vv) return
    const root = document.documentElement.style
    const sync = () => {
      root.setProperty('--vv-top', `${vv.offsetTop}px`)
      root.setProperty(
        '--vv-bottom',
        `${Math.max(0, document.documentElement.clientHeight - vv.offsetTop - vv.height)}px`
      )
      root.setProperty('--vv-height', `${vv.height}px`)
    }
    sync()
    vv.addEventListener('resize', sync)
    vv.addEventListener('scroll', sync)
    return () => {
      vv.removeEventListener('resize', sync)
      vv.removeEventListener('scroll', sync)
      for (const name of ['--vv-top', '--vv-bottom', '--vv-height']) root.removeProperty(name)
    }
  }, [coarse])
}
