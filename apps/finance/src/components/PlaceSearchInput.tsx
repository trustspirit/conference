import { useState, useEffect, useRef, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, TextField } from 'trust-ui-react'
import { PlaceCoord } from '../types'
import { loadKakaoSDK } from '../lib/kakaoLoader'

interface Props {
  label: string
  value: string
  coord?: PlaceCoord
  onChange: (text: string, coord?: PlaceCoord) => void
  placeholder?: string
  required?: boolean
}

interface SearchResult {
  placeName: string
  addressName: string
  lat: number
  lng: number
}

export default function PlaceSearchInput({
  label,
  value,
  coord,
  onChange,
  placeholder,
  required
}: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState(value)
  const [syncedValue, setSyncedValue] = useState(value)
  const [results, setResults] = useState<SearchResult[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [isManual, setIsManual] = useState(false)
  const [sdkReady, setSdkReady] = useState(false)
  const placesRef = useRef<kakao.maps.services.Places | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  if (value !== syncedValue) {
    setSyncedValue(value)
    setQuery(value)
  }

  useEffect(() => {
    let cancelled = false
    loadKakaoSDK()
      .then(() => {
        if (cancelled) return
        placesRef.current = new kakao.maps.services.Places()
        setSdkReady(true)
      })
      .catch(() => {
        if (!cancelled) setIsManual(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handler = (e: Event) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handler)
    document.addEventListener('touchstart', handler)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('touchstart', handler)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const search = useCallback((keyword: string) => {
    if (!placesRef.current || keyword.trim().length < 2) {
      setResults([])
      return
    }
    placesRef.current.keywordSearch(
      keyword,
      (data, status) => {
        if (status === 'OK') {
          setResults(
            data.slice(0, 5).map((item) => ({
              placeName: item.place_name,
              addressName: item.road_address_name || item.address_name,
              lat: parseFloat(item.y),
              lng: parseFloat(item.x)
            }))
          )
          setShowDropdown(true)
        } else {
          setResults([])
        }
      },
      { size: 5 }
    )
  }, [])

  const handleTextChange = (text: string) => {
    setQuery(text)
    // Typing invalidates any previously picked place, so its coordinate is dropped.
    onChange(text, undefined)
    if (isManual || !sdkReady) return
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => search(text), 300)
  }

  const handleSelect = (result: SearchResult) => {
    setQuery(result.placeName)
    setShowDropdown(false)
    setResults([])
    onChange(result.placeName, {
      lat: result.lat,
      lng: result.lng,
      placeName: result.placeName,
      addressName: result.addressName
    })
  }

  const handleManualInput = () => {
    setIsManual(true)
    setShowDropdown(false)
    setResults([])
    onChange(query, undefined)
  }

  if (isManual || !sdkReady) {
    return (
      <div>
        <TextField
          label={label}
          required={required}
          placeholder={placeholder || t('field.departure')}
          value={query}
          onChange={(e) => handleTextChange(e.target.value)}
          fullWidth
        />
        {sdkReady && isManual && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-1"
            onClick={() => setIsManual(false)}
          >
            {t('field.placeSearchPlaceholder')}
          </Button>
        )}
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative">
      <TextField
        label={label}
        required={required}
        placeholder={placeholder || t('field.placeSearchPlaceholder')}
        value={query}
        onChange={(e) => handleTextChange(e.target.value)}
        onFocus={() => {
          if (results.length > 0) setShowDropdown(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setShowDropdown(false)
        }}
        autoComplete="off"
        fullWidth
      />
      {coord && <p className="mt-0.5 truncate text-xs text-finance-muted">{coord.addressName}</p>}
      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-finance-border bg-finance-panel shadow-md">
          {results.map((r, i) => (
            <button
              key={i}
              type="button"
              className="w-full border-b border-finance-border-soft px-3 py-2 text-left last:border-b-0 hover:bg-finance-primary-surface focus-visible:bg-finance-primary-surface focus-visible:outline-none"
              onClick={() => handleSelect(r)}
            >
              <span className="text-sm font-medium text-finance-text">{r.placeName}</span>
              <span className="block truncate text-xs text-finance-muted">{r.addressName}</span>
            </button>
          ))}
          <button
            type="button"
            className="w-full border-t border-finance-border px-3 py-2 text-left text-sm text-finance-muted hover:bg-finance-primary-subtle focus-visible:bg-finance-primary-subtle focus-visible:outline-none"
            onClick={handleManualInput}
          >
            {t('field.manualInput')}
          </button>
        </div>
      )}
    </div>
  )
}
