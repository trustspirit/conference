import { useEffect } from 'react'

/** Browser tab close / reload prompt while `shouldWarn()` is true. */
export function useBeforeUnloadGuard(shouldWarn: () => boolean) {
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (shouldWarn()) e.preventDefault()
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [shouldWarn])
}
