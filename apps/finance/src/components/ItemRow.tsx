import { useState, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Currency, RequestItem, TransportDetail, TransportType, TripType } from '../types'
import { BUDGET_CODES } from '../constants/budgetCodes'
import { Select, TextField, IconButton, Tooltip } from 'trust-ui-react'
import PlaceSearchInput from './PlaceSearchInput'
import MiniMap from './MiniMap'
import { CloseIcon } from './Icons'
import { loadKakaoSDK } from '../lib/kakaoLoader'
import { CURRENCY_SYMBOL, formatAmount, getItemCurrency } from '../lib/currency'
import { httpsCallable } from 'firebase/functions'
import { functions } from '@conference/firebase'

interface Props {
  index: number
  item: RequestItem
  /** Async callers must use the updater form to patch the latest item, not a stale snapshot. */
  onChange: (index: number, item: RequestItem | ((prev: RequestItem) => RequestItem)) => void
  onRemove: (index: number) => void
  canRemove: boolean
  perKmRate?: number
  error?: string
  onRoutePathChange?: (path: number[] | undefined) => void
}

const TRANSPORT_BUDGET_CODE = 5110
export const DEFAULT_PER_KM_RATE = 250

const emptyTransportDetail = (): TransportDetail => ({
  transportType: 'car',
  tripType: 'round',
  departure: '',
  destination: ''
})

export function calcCarTransportAmount(detail: TransportDetail, perKmRate: number): number {
  if (!detail.distanceKm || detail.transportType !== 'car') return 0
  const multiplier = detail.tripType === 'round' ? 2 : 1
  return detail.distanceKm * perKmRate * multiplier
}

export default function ItemRow({
  index,
  item,
  onChange,
  onRemove,
  canRemove,
  perKmRate = DEFAULT_PER_KM_RATE,
  error,
  onRoutePathChange
}: Props) {
  const { t } = useTranslation()
  const distanceInputId = useId()
  const [isCalculating, setIsCalculating] = useState(false)
  const [calcError, setCalcError] = useState<string | null>(null)
  const [sdkLoaded, setSdkLoaded] = useState(false)
  const [routePath, setRoutePath] = useState<number[]>()

  const budgetOptions = [
    { value: '', label: t('budgetCode.select') },
    ...BUDGET_CODES.map((bc, i) => ({
      value: String(i),
      label: `${bc.code} - ${t(`budgetCode.items.${bc.descKey}`)}`
    }))
  ]

  const currentIndex = item.budgetDescKey
    ? BUDGET_CODES.findIndex(
        (bc) => bc.code === item.budgetCode && bc.descKey === item.budgetDescKey
      )
    : BUDGET_CODES.findIndex((bc) => bc.code === item.budgetCode)
  const currentValue = currentIndex >= 0 ? String(currentIndex) : ''

  const matchedBudget = currentIndex >= 0 ? BUDGET_CODES[currentIndex] : undefined
  const isTransport =
    item.budgetCode === TRANSPORT_BUDGET_CODE && matchedBudget?.category === 'Transportation'
  const detail = item.transportDetail || emptyTransportDetail()
  const isCar = detail.transportType === 'car'

  const isAmountDisabled = isTransport && isCar
  // Car transport amount is computed from a KRW per-km rate, so we force KRW for those items.
  const itemCurrency: Currency = isAmountDisabled ? 'KRW' : getItemCurrency(item)

  const applyTransportPatch = (prev: RequestItem, patch: Partial<TransportDetail>): RequestItem => {
    const before = prev.transportDetail || emptyTransportDetail()
    const updated = { ...before, ...patch }
    const routeChanged = (['departureCoord', 'destinationCoord', 'transportType'] as const).some(
      (key) => key in patch && JSON.stringify(patch[key]) !== JSON.stringify(before[key])
    )
    if (routeChanged) delete updated.routeMapImage
    if (patch.transportType === 'public') {
      delete updated.distanceKm
      delete updated.departureCoord
      delete updated.destinationCoord
      updated.departure = ''
      updated.destination = ''
    }
    // Firestore rejects undefined values.
    for (const key of Object.keys(updated)) {
      if ((updated as Record<string, unknown>)[key] === undefined) {
        delete (updated as Record<string, unknown>)[key]
      }
    }
    const newItem: RequestItem = { ...prev, transportDetail: updated }
    if (updated.transportType === 'car') {
      newItem.amount = calcCarTransportAmount(updated, perKmRate)
    }
    if (patch.transportType === 'public') {
      newItem.amount = 0
    }
    return newItem
  }

  const updateTransportDetail = (patch: Partial<TransportDetail>) => {
    onChange(index, (prev) => applyTransportPatch(prev, patch))
  }

  const handleBudgetChange = (value: string) => {
    const idx = parseInt(value)
    const bc = isNaN(idx) ? undefined : BUDGET_CODES[idx]
    const code = bc?.code ?? 0
    const updated: RequestItem = { ...item, budgetCode: code, budgetDescKey: bc?.descKey }
    const isTransportItem = code === TRANSPORT_BUDGET_CODE && bc?.category === 'Transportation'
    if (isTransportItem && !item.transportDetail) {
      updated.transportDetail = emptyTransportDetail()
      updated.amount = 0
    }
    if (!isTransportItem) delete updated.transportDetail
    if (isTransportItem) updated.currency = 'KRW'
    onChange(index, updated)
  }

  const toggleCurrency = () => {
    if (isAmountDisabled) return
    const next: Currency = itemCurrency === 'KRW' ? 'USD' : 'KRW'
    // Reset amount so a KRW value like 50000 isn't silently re-read as $50,000
    onChange(index, { ...item, currency: next, amount: 0 })
  }

  useEffect(() => {
    if (!isTransport || !isCar) return
    let cancelled = false
    loadKakaoSDK()
      .then(() => {
        if (!cancelled) setSdkLoaded(true)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [isTransport, isCar])

  const lookupKey = [
    detail.departureCoord?.lat,
    detail.departureCoord?.lng,
    detail.destinationCoord?.lat,
    detail.destinationCoord?.lng,
    detail.transportType
  ].join()
  // A loaded row whose distance and map were already computed (e.g. a rejected request
  // being resubmitted) must keep its amount until the route itself changes. Comparing
  // keys rather than a "first run" flag keeps StrictMode's double mount from looking up.
  const skipLookupKeyRef = useRef(detail.distanceKm && detail.routeMapImage ? lookupKey : null)

  useEffect(() => {
    const depCoord = detail.departureCoord
    const destCoord = detail.destinationCoord
    if (lookupKey === skipLookupKeyRef.current) return
    skipLookupKeyRef.current = null
    if (!depCoord || !destCoord || !isCar) return

    // Per-run flag so a late response can't overwrite a newer distance.
    let cancelled = false
    setIsCalculating(true)
    setCalcError(null)
    setRoutePath(undefined)
    onRoutePathChange?.(undefined)

    const calcDistance = httpsCallable<
      { origin: { lat: number; lng: number }; destination: { lat: number; lng: number } },
      { distanceMeters: number; routePath: number[] }
    >(functions, 'calculateDistance')

    calcDistance({
      origin: { lat: depCoord.lat, lng: depCoord.lng },
      destination: { lat: destCoord.lat, lng: destCoord.lng }
    })
      .then((result) => {
        if (cancelled) return
        const km = Math.round(result.data.distanceMeters / 1000)
        updateTransportDetail({ distanceKm: km })
        setRoutePath(result.data.routePath)
        onRoutePathChange?.(result.data.routePath)
      })
      .catch((err) => {
        if (cancelled) return
        console.error('Distance calculation failed:', err)
        setCalcError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (!cancelled) setIsCalculating(false)
      })

    return () => {
      cancelled = true
    }
    // Only a coordinate or mode change warrants a new (billed) route lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookupKey])

  const amountPlaceholder = isAmountDisabled
    ? t('field.carAmountAutoCalc')
    : t(itemCurrency === 'USD' ? 'field.amountPlaceholderUsd' : 'field.amountPlaceholderKrw')

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <span className="w-5 shrink-0 pt-2 text-sm tabular-nums text-finance-muted">
          {index + 1}
        </span>
        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_8.5rem] gap-2 sm:flex sm:flex-wrap">
          <div className="col-span-2 sm:min-w-[120px] sm:flex-1">
            <TextField
              aria-label={t('field.itemDescriptionPlaceholder')}
              placeholder={t('field.itemDescriptionPlaceholder')}
              value={item.description}
              onChange={(e) => onChange(index, { ...item, description: e.target.value })}
              error={!!error}
              fullWidth
            />
          </div>
          <div className="min-w-0 sm:w-64 sm:shrink-0">
            <Select
              aria-label={t('field.budgetCode')}
              options={budgetOptions}
              value={currentValue}
              onChange={(v) => handleBudgetChange(v as string)}
              placeholder={t('budgetCode.select')}
              fullWidth
              searchable
            />
          </div>
          <div className="sm:w-40 sm:shrink-0">
            <TextField
              type="number"
              inputMode={itemCurrency === 'USD' ? 'decimal' : 'numeric'}
              aria-label={amountPlaceholder}
              placeholder={amountPlaceholder}
              value={item.amount || ''}
              onChange={(e) =>
                onChange(index, {
                  ...item,
                  amount:
                    itemCurrency === 'USD'
                      ? parseFloat(e.target.value) || 0
                      : parseInt(e.target.value) || 0
                })
              }
              disabled={isAmountDisabled}
              fullWidth
              prefix={
                <button
                  type="button"
                  onClick={toggleCurrency}
                  disabled={isAmountDisabled}
                  title={
                    isAmountDisabled
                      ? t('field.currencyLockedKrw')
                      : itemCurrency === 'KRW'
                        ? t('field.currencyToggleToUsd')
                        : t('field.currencyToggleToKrw')
                  }
                  aria-label={t('field.currency')}
                  className="-mx-1.5 -my-2 rounded px-2 py-2 text-sm font-semibold text-finance-primary transition-colors hover:bg-finance-primary-surface disabled:cursor-not-allowed disabled:text-finance-muted"
                >
                  {CURRENCY_SYMBOL[itemCurrency]}
                </button>
              }
            />
          </div>
        </div>
        {canRemove && (
          <IconButton
            shape="pill"
            type="button"
            variant="ghost"
            size="sm"
            label={t('form.removeItem', { index: index + 1 })}
            icon={<CloseIcon className="h-4 w-4" />}
            onClick={() => onRemove(index)}
          />
        )}
      </div>
      {error && (
        <p className="pl-7 text-xs text-finance-danger" role="alert">
          {error}
        </p>
      )}

      {isTransport && (
        <div className="space-y-3 rounded-lg border border-finance-border bg-finance-surface p-3 sm:ml-7">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label={t('field.transportType')}
              required
              options={[
                { value: 'car', label: t('field.transportCar') },
                { value: 'public', label: t('field.transportPublic') }
              ]}
              value={detail.transportType}
              onChange={(v) => updateTransportDetail({ transportType: v as TransportType })}
              fullWidth
            />
            <Select
              label={t('field.tripType')}
              required
              options={[
                { value: 'round', label: t('field.tripRound') },
                { value: 'one_way', label: t('field.tripOneWay') }
              ]}
              value={detail.tripType}
              onChange={(v) => updateTransportDetail({ tripType: v as TripType })}
              fullWidth
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {isCar && sdkLoaded ? (
              <>
                <PlaceSearchInput
                  label={t('field.departure')}
                  required
                  value={detail.departure}
                  coord={detail.departureCoord}
                  onChange={(text, coord) =>
                    updateTransportDetail({
                      departure: text,
                      departureCoord: coord,
                      ...(coord ? {} : { distanceKm: undefined })
                    })
                  }
                  placeholder={t('field.placeSearchPlaceholder')}
                />
                <PlaceSearchInput
                  label={t('field.destination')}
                  required
                  value={detail.destination}
                  coord={detail.destinationCoord}
                  onChange={(text, coord) =>
                    updateTransportDetail({
                      destination: text,
                      destinationCoord: coord,
                      ...(coord ? {} : { distanceKm: undefined })
                    })
                  }
                  placeholder={t('field.placeSearchPlaceholder')}
                />
              </>
            ) : (
              <>
                <TextField
                  label={t('field.departure')}
                  required
                  placeholder={t('field.departure')}
                  value={detail.departure}
                  onChange={(e) => updateTransportDetail({ departure: e.target.value })}
                  fullWidth
                />
                <TextField
                  label={t('field.destination')}
                  required
                  placeholder={t('field.destination')}
                  value={detail.destination}
                  onChange={(e) => updateTransportDetail({ destination: e.target.value })}
                  fullWidth
                />
              </>
            )}
          </div>
          {isCar && sdkLoaded && (detail.departureCoord || detail.destinationCoord) && (
            <MiniMap
              departure={detail.departureCoord}
              destination={detail.destinationCoord}
              routePath={routePath}
            />
          )}
          {isCar && (
            <div className="space-y-1">
              <div className="flex items-center gap-1">
                <label
                  htmlFor={distanceInputId}
                  className="text-xs font-medium text-finance-text-secondary"
                >
                  {t('field.distanceKm')} <span className="text-finance-danger">*</span>
                </label>
                <Tooltip content={t('field.distanceKmHint')} mobileVariant="tap" maxWidth={256}>
                  <button
                    type="button"
                    aria-label={t('field.distanceKmHint')}
                    className="-m-1.5 inline-flex cursor-help items-center justify-center p-2"
                  >
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-finance-border text-[10px] font-semibold text-finance-muted">
                      ?
                    </span>
                  </button>
                </Tooltip>
              </div>
              <TextField
                id={distanceInputId}
                type="number"
                inputMode="numeric"
                placeholder={isCalculating ? t('field.calculatingDistance') : 'km'}
                value={detail.distanceKm || ''}
                onChange={(e) =>
                  updateTransportDetail({ distanceKm: parseInt(e.target.value) || undefined })
                }
                disabled={isCalculating || !!(detail.departureCoord && detail.destinationCoord)}
                fullWidth
              />
              {calcError && <p className="text-xs text-finance-danger">{calcError}</p>}
              {detail.distanceKm && (
                <p className="text-xs tabular-nums text-finance-muted">
                  = {detail.distanceKm}km × {formatAmount(perKmRate, 'KRW')} ×{' '}
                  {detail.tripType === 'round' ? '2' : '1'} ={' '}
                  <span className="font-medium text-finance-text">
                    {formatAmount(calcCarTransportAmount(detail, perKmRate), 'KRW')}
                  </span>
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
