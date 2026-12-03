import { useEffect, useState } from 'react'

/**
 * Blob URLs for local previews. Created inside the effect (not useMemo) so the
 * StrictMode mount → cleanup → remount cycle never leaves revoked URLs on screen.
 */
export function useObjectUrls(files: readonly File[]): string[] {
  const [entry, setEntry] = useState<{ files: readonly File[]; urls: string[] }>({
    files: [],
    urls: []
  })

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f))
    setEntry({ files, urls })
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [files])

  return entry.files === files ? entry.urls : []
}

export function useObjectUrl(file: File | null): string | null {
  const [entry, setEntry] = useState<{ file: File | null; url: string | null }>({
    file: null,
    url: null
  })

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setEntry({ file, url })
    return () => URL.revokeObjectURL(url)
  }, [file])

  return file && entry.file === file ? entry.url : null
}
