import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { RequestItem } from '../../../types'

async function toDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

/**
 * Route maps are inlined as data URLs so they still render when the page is
 * printed with Ctrl+P; the original URL is the fallback until then.
 */
function useRouteMapDataUrls(urls: string[]) {
  const unique = [...new Set(urls)].sort()
  return useQuery({
    queryKey: ['routeMapDataUrls', ...unique],
    queryFn: async () => {
      const entries = await Promise.all(unique.map(async (u) => [u, await toDataUrl(u)] as const))
      return new Map(entries.filter((e): e is [string, string] => e[1] !== null))
    },
    enabled: unique.length > 0,
    staleTime: Infinity
  })
}

export default function RouteMapGallery({ items }: { items: RequestItem[] }) {
  const { t } = useTranslation()
  const mapItems = items.filter((item) => item.transportDetail?.routeMapImage?.url)
  const { data: dataUrls } = useRouteMapDataUrls(
    mapItems.map((item) => item.transportDetail!.routeMapImage!.url)
  )
  if (mapItems.length === 0) return null

  return (
    <section className="mb-6">
      <h3 className="mb-2 text-sm font-semibold text-finance-primary">{t('field.routeMap')}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {mapItems.map((item, idx) => {
          const detail = item.transportDetail!
          const url = detail.routeMapImage!.url
          return (
            <div key={idx} className="overflow-hidden rounded-lg border border-finance-border">
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="block print:pointer-events-none"
              >
                <img
                  src={dataUrls?.get(url) || url}
                  alt={`${detail.departure} → ${detail.destination}`}
                  className="h-[160px] w-full bg-finance-surface object-contain"
                />
              </a>
              <div className="border-t border-finance-border bg-finance-surface px-3 py-1.5 text-xs text-finance-muted">
                {detail.departure} → {detail.destination}
                {detail.distanceKm && ` · ${detail.distanceKm}km`}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
