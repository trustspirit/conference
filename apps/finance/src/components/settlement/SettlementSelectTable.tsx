import type { ReactNode } from 'react'
import { Button, Checkbox } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import { PaymentRequest } from '../../types'
import EmptyState from '../EmptyState'
import { TableSkeleton, TextSkeleton } from '../skeletons'
import { CheckIcon } from '../Icons'
import CorporateCardBadge from './CorporateCardBadge'
import BudgetWarningBanner from '../BudgetWarningBanner'
import { BudgetUsage } from '../../hooks/useBudgetUsage'
import FinanceTable from '../table/FinanceTable'
import { formatTotals } from '../../lib/currency'
import DecisionBar, { DecisionBarSpacer } from '../DecisionBar'
import { cn } from '../../lib/cn'

interface Props {
  requests: PaymentRequest[]
  selected: Set<string>
  loading: boolean
  loadError: ReactNode
  budgetUsage: BudgetUsage | null
  selectedSummary: { count: number; payeeCount: number; amount: string } | null
  onRowClick: (id: string, index: number, e: { shiftKey: boolean }) => void
  onToggleAll: () => void
  onStartReview: () => void
}

export default function SettlementSelectTable({
  requests,
  selected,
  loading,
  loadError,
  budgetUsage,
  selectedSummary,
  onRowClick,
  onToggleAll,
  onStartReview
}: Props) {
  const { t } = useTranslation()
  const allSelected = requests.length > 0 && selected.size === requests.length
  const someSelected = selected.size > 0 && !allSelected

  return (
    <>
      <div className="mb-6">
        <h1 className="finance-page-title">{t('settlement.title')}</h1>
        <p className="text-sm text-finance-muted mt-1">{t('settlement.description')}</p>
      </div>

      <BudgetWarningBanner budgetUsage={budgetUsage} className="mb-4" />

      <DecisionBar
        leading={
          selectedSummary && (
            <div aria-live="polite" className="tabular-nums">
              <p className="hidden sm:block">{t('settlement.selectedSummary', selectedSummary)}</p>
              <div className="leading-tight sm:hidden">
                <p className="text-xs text-finance-muted">
                  {t('settlement.selectedShort', selectedSummary)}
                </p>
                <p className="whitespace-nowrap font-semibold">{selectedSummary.amount}</p>
              </div>
            </div>
          )
        }
      >
        <Button
          shape="pill"
          variant="primary"
          onClick={onStartReview}
          disabled={selected.size === 0}
        >
          {t('settlement.startReview', { count: selected.size })}
        </Button>
      </DecisionBar>

      {requests.some((req) => req.isCorporateCard) && (
        <p className="mb-3 text-xs text-finance-muted">{t('settlement.corporateCardHint')}</p>
      )}

      {loading ? (
        <TableSkeleton
          columns={[
            { label: '', className: 'w-10' },
            t('field.date'),
            t('field.payee'),
            t('field.committee'),
            t('field.items'),
            { label: t('field.totalAmount'), align: 'right' }
          ]}
          cells={[
            <TextSkeleton key="check" w={1} />,
            <TextSkeleton key="date" w={5} />,
            <TextSkeleton key="payee" w={3} />,
            <TextSkeleton key="committee" w={2} />,
            <TextSkeleton key="items" w={2} />,
            <TextSkeleton key="amount" w={5} />
          ]}
          cardsClassName="space-y-2"
          card={
            <div className="finance-panel rounded-lg p-3 text-sm">
              <div className="mb-1 flex items-start justify-between gap-2">
                <TextSkeleton w={6} />
                <TextSkeleton w={2} />
              </div>
              <div className="font-medium">
                <TextSkeleton w={3} />
              </div>
              <div className="mt-1 flex items-center justify-between gap-3">
                <TextSkeleton w={2} />
                <TextSkeleton w={5} />
              </div>
            </div>
          }
        />
      ) : loadError ? (
        loadError
      ) : requests.length === 0 ? (
        <EmptyState title={t('settlement.noApproved')} />
      ) : (
        <>
          <div className="sm:hidden">
            <label className="finance-panel mb-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-finance-body">
              <Checkbox checked={allSelected} indeterminate={someSelected} onChange={onToggleAll} />
              {t('settlement.selectAll')}
            </label>
            <div className="space-y-2">
              {requests.map((req, index) => {
                const isSelected = selected.has(req.id)
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={(e) => onRowClick(req.id, index, e)}
                    aria-pressed={isSelected}
                    className={cn(
                      'finance-panel block w-full rounded-lg p-3 text-left transition-colors',
                      isSelected && 'border-finance-primary bg-finance-primary-surface'
                    )}
                  >
                    <div className="mb-1 flex items-start justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium tabular-nums text-finance-primary">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                            isSelected
                              ? 'border-finance-primary bg-finance-primary text-white'
                              : 'border-finance-border bg-white'
                          )}
                        >
                          {isSelected && <CheckIcon className="h-3 w-3" />}
                        </span>
                        {req.date}
                      </span>
                      <span className="text-sm text-finance-muted">
                        {req.committee === 'operations'
                          ? t('committee.operationsShort')
                          : t('committee.preparationShort')}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-finance-text">
                      {req.payee}
                      {req.isCorporateCard && <CorporateCardBadge />}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3 text-sm">
                      <span className="text-finance-muted">
                        {t('form.itemCount', { count: req.items.length })}
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatTotals(req.totalAmount, req.totalAmountUsd || 0)}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="finance-panel hidden rounded-lg overflow-hidden sm:block">
            <FinanceTable variant="plain" minWidthClassName="min-w-[720px]">
              <FinanceTable.Head>
                <tr>
                  <FinanceTable.Th className="w-10">
                    <Checkbox
                      checked={allSelected}
                      indeterminate={someSelected}
                      onChange={onToggleAll}
                      aria-label={t('settlement.selectAll')}
                    />
                  </FinanceTable.Th>
                  <FinanceTable.Th>{t('field.date')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('field.payee')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('field.committee')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('field.items')}</FinanceTable.Th>
                  <FinanceTable.Th align="right">{t('field.totalAmount')}</FinanceTable.Th>
                </tr>
              </FinanceTable.Head>
              <FinanceTable.Body>
                {requests.map((req, index) => (
                  <FinanceTable.Row
                    key={req.id}
                    selected={selected.has(req.id)}
                    className="cursor-pointer select-none"
                    onClick={(e) => onRowClick(req.id, index, e)}
                  >
                    <FinanceTable.Td onClick={(e) => e.stopPropagation()}>
                      {/* onClick (not onChange) so Shift+click on the box selects a range too. */}
                      <Checkbox
                        checked={selected.has(req.id)}
                        onChange={() => {}}
                        onClick={(e) => onRowClick(req.id, index, e)}
                        aria-label={req.payee}
                      />
                    </FinanceTable.Td>
                    <FinanceTable.Td>{req.date}</FinanceTable.Td>
                    <FinanceTable.Td>
                      {req.payee}
                      {req.isCorporateCard && <CorporateCardBadge />}
                    </FinanceTable.Td>
                    <FinanceTable.Td>
                      {req.committee === 'operations'
                        ? t('committee.operationsShort')
                        : t('committee.preparationShort')}
                    </FinanceTable.Td>
                    <FinanceTable.Td>
                      {t('form.itemCount', { count: req.items.length })}
                    </FinanceTable.Td>
                    <FinanceTable.Td align="right" className="tabular-nums">
                      {formatTotals(req.totalAmount, req.totalAmountUsd || 0)}
                    </FinanceTable.Td>
                  </FinanceTable.Row>
                ))}
              </FinanceTable.Body>
            </FinanceTable>
            <div className="border-t border-finance-border bg-finance-surface px-4 py-2 text-xs text-finance-muted">
              <kbd className="font-sans font-medium">Shift</kbd>+Click:{' '}
              {t('settlement.shiftSelectHint')}
            </div>
          </div>
        </>
      )}
      <DecisionBarSpacer />
    </>
  )
}
