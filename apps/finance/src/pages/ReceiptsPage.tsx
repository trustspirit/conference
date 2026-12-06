import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useToast, Button, Checkbox } from 'trust-ui-react'
import { useProject } from '../contexts/ProjectContext'
import { useInfiniteRequests } from '../hooks/queries/useRequests'
import { Committee, Receipt } from '../types'
import Layout from '../components/Layout'
import { DownloadIcon } from '../components/Icons'
import { TableSkeleton, TextSkeleton, ThumbSkeleton } from '../components/skeletons'
import CommitteeFilter, { type CommitteeFilterValue } from '../components/CommitteeFilter'
import {
  RECEIPT_DOWNLOAD_CONCURRENCY,
  base64ToBytes,
  createReceiptDownloadFn,
  downloadStoredFile,
  mapWithConcurrency,
  type ReceiptDownloadFn
} from '../lib/receiptDownload'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import LoadErrorBanner from '../components/LoadErrorBanner'
import DecisionBar, { DecisionBarSpacer } from '../components/DecisionBar'
import InfiniteScrollSentinel from '../components/InfiniteScrollSentinel'
import FinanceTable from '../components/table/FinanceTable'
import ReceiptThumb from '../components/ReceiptThumb'
import JSZip from 'jszip'
import SelectAllBar from '../components/SelectAllBar'
import { cn } from '../lib/cn'

interface ReceiptRow {
  receipt: Receipt
  requestDate: string
  payee: string
  committee: Committee
  requestId: string
}

const fileExtension = (fileName: string) => fileName.split('.').pop() || 'jpg'

async function downloadReceiptBytes(
  downloadFn: ReceiptDownloadFn,
  receipt: Receipt
): Promise<{ bytes: Uint8Array; ext: string } | null> {
  const ext = fileExtension(receipt.fileName)
  try {
    if (receipt.storagePath) {
      const file = await downloadStoredFile(downloadFn, receipt.storagePath)
      return { bytes: base64ToBytes(file.data), ext }
    }
    const url = receipt.url || receipt.driveUrl
    if (!url) return null
    const response = await fetch(url, { mode: 'cors' })
    if (!response.ok) return null
    const blob = await response.blob()
    if (blob.size === 0) return null
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext }
  } catch (err) {
    console.warn('Download error:', receipt.fileName, err)
    return null
  }
}

function saveBlob(blob: Blob, fileName: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  URL.revokeObjectURL(link.href)
}

export default function ReceiptsPage() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { currentProject } = useProject()
  const {
    data,
    isLoading: loading,
    error,
    isFetchNextPageError,
    refetch,
    isFetching,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage
  } = useInfiniteRequests(currentProject?.id)
  const [committeeFilter, setCommitteeFilter] = useState<CommitteeFilterValue>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [downloading, setDownloading] = useState(false)

  const rows: ReceiptRow[] = useMemo(() => {
    const requests = data?.pages.flatMap((p) => p.items) ?? []
    // A resubmission reuses its original's receipts, so the replaced original is hidden.
    const resubmittedIds = new Set(requests.map((r) => r.originalRequestId).filter(Boolean))
    const result: ReceiptRow[] = []
    for (const req of requests) {
      if (req.status === 'cancelled' || resubmittedIds.has(req.id)) continue
      for (const receipt of req.receipts) {
        result.push({
          receipt,
          requestDate: req.date,
          payee: req.payee,
          committee: req.committee,
          requestId: req.id
        })
      }
    }
    return result
  }, [data])

  const filtered =
    committeeFilter === 'all' ? rows : rows.filter((r) => r.committee === committeeFilter)

  const getRowKey = (row: ReceiptRow) =>
    `${row.requestId}:${row.receipt.storagePath || row.receipt.url || row.receipt.fileName}`

  const allSelected = filtered.length > 0 && filtered.every((row) => selected.has(getRowKey(row)))
  const someSelected = selected.size > 0

  const toggleAll = () => {
    if (allSelected) {
      setSelected(new Set())
    } else {
      setSelected(new Set(filtered.map(getRowKey)))
    }
  }

  const toggleOne = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleFilterChange = (f: CommitteeFilterValue) => {
    setCommitteeFilter(f)
    setSelected(new Set())
  }

  const handleDownload = async () => {
    if (selected.size === 0) return
    setDownloading(true)

    try {
      const selectedRows = filtered.filter((row) => selected.has(getRowKey(row)))
      const downloadFn = createReceiptDownloadFn()

      if (selectedRows.length === 1) {
        const row = selectedRows[0]
        const file = await downloadReceiptBytes(downloadFn, row.receipt)
        if (!file) {
          toast({ variant: 'danger', message: t('receipts.downloadFailed') })
          return
        }
        saveBlob(
          new Blob([file.bytes as unknown as BlobPart]),
          `${row.requestDate}_${row.payee}.${file.ext}`
        )
        return
      }

      const files = await mapWithConcurrency(selectedRows, RECEIPT_DOWNLOAD_CONCURRENCY, (row) =>
        downloadReceiptBytes(downloadFn, row.receipt)
      )
      const zip = new JSZip()
      let failCount = 0
      files.forEach((file, i) => {
        if (!file) {
          failCount++
          return
        }
        const row = selectedRows[i]
        zip.file(`${row.requestDate}_${row.payee}_${i + 1}.${file.ext}`, file.bytes)
      })

      if (failCount > 0) {
        toast({
          variant: 'danger',
          message: t('receipts.partialDownload', {
            failed: failCount,
            total: selectedRows.length
          })
        })
      }
      if (Object.keys(zip.files).length === 0) return

      const content = await zip.generateAsync({ type: 'blob' })
      const label = committeeFilter === 'all' ? 'all' : t(`committee.${committeeFilter}Short`)
      saveBlob(content, `receipts_${label}_${new Date().toISOString().slice(0, 10)}.zip`)
    } catch (err) {
      console.error('Download failed:', err)
      toast({ variant: 'danger', message: t('receipts.downloadFailed') })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Layout>
      <PageHeader title={t('receipts.title')} />

      <CommitteeFilter value={committeeFilter} onChange={handleFilterChange} className="mb-4" />

      <DecisionBar
        leading={
          someSelected && (
            <span aria-live="polite" className="tabular-nums">
              {t('receipts.selectedCount', { count: selected.size })}
            </span>
          )
        }
      >
        <Button
          variant="primary"
          shape="pill"
          onClick={handleDownload}
          disabled={!someSelected}
          loading={downloading}
          startIcon={<DownloadIcon className="h-4 w-4" />}
        >
          {selected.size > 1
            ? t('receipts.downloadZip', { count: selected.size })
            : t('receipts.download')}
        </Button>
      </DecisionBar>

      <p className="mb-4 text-xs text-finance-muted">
        {t('receipts.totalCount', { count: filtered.length })}
      </p>

      {loading ? (
        <TableSkeleton
          rows={8}
          columns={[
            { label: '', className: 'w-10' },
            t('field.receipts'),
            t('field.payee'),
            t('field.date'),
            t('field.committee'),
            ''
          ]}
          cells={[
            <TextSkeleton key="check" w={1} />,
            <div key="receipt" className="flex items-center gap-3">
              <ThumbSkeleton />
              <TextSkeleton w={8} className="text-xs" />
            </div>,
            <TextSkeleton key="payee" w={3} />,
            <TextSkeleton key="date" w={5} />,
            <TextSkeleton key="committee" w={2} />,
            <TextSkeleton key="view" w={3} className="text-xs" />
          ]}
          cardsClassName="space-y-2"
          card={
            <div className="finance-panel flex items-center gap-3 rounded-lg p-3">
              <TextSkeleton w={1} />
              <ThumbSkeleton />
              <div className="min-w-0 flex-1">
                <TextSkeleton w={8} className="block w-fit text-sm font-medium" />
                <TextSkeleton w={9} className="block w-fit text-xs" />
                <TextSkeleton w={6} className="block w-fit text-xs" />
              </div>
            </div>
          }
        />
      ) : error && !data ? (
        <LoadErrorBanner onRetry={() => refetch()} retrying={isFetching} />
      ) : filtered.length === 0 && !hasNextPage ? (
        <EmptyState title={t('receipts.noReceipts')} />
      ) : (
        <>
          <div className="hidden sm:block">
            <FinanceTable>
              <FinanceTable.Head>
                <tr>
                  <FinanceTable.Th className="w-10">
                    <Checkbox
                      checked={allSelected}
                      onChange={toggleAll}
                      aria-label={t('receipts.selectAllLoaded', { count: filtered.length })}
                    />
                  </FinanceTable.Th>
                  <FinanceTable.Th>{t('field.receipts')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('field.payee')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('field.date')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('field.committee')}</FinanceTable.Th>
                  <FinanceTable.Th align="center"></FinanceTable.Th>
                </tr>
              </FinanceTable.Head>
              <FinanceTable.Body>
                {filtered.map((row) => {
                  const key = getRowKey(row)
                  const imgUrl = row.receipt.url || row.receipt.driveUrl
                  return (
                    <FinanceTable.Row key={key} selected={selected.has(key)}>
                      <FinanceTable.Td>
                        <Checkbox
                          checked={selected.has(key)}
                          onChange={() => toggleOne(key)}
                          aria-label={row.receipt.fileName}
                        />
                      </FinanceTable.Td>
                      <FinanceTable.Td>
                        <div className="flex min-w-0 items-center gap-3">
                          <a
                            href={imgUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-w-0 items-center gap-3 text-xs text-finance-primary hover:underline"
                          >
                            <ReceiptThumb
                              url={row.receipt.url || row.receipt.driveUrl || ''}
                              fileName={row.receipt.fileName}
                            />
                            <span className="max-w-[240px] truncate">{row.receipt.fileName}</span>
                          </a>
                        </div>
                      </FinanceTable.Td>
                      <FinanceTable.Td className="text-finance-text">{row.payee}</FinanceTable.Td>
                      <FinanceTable.Td className="tabular-nums text-finance-muted">
                        {row.requestDate}
                      </FinanceTable.Td>
                      <FinanceTable.Td className="text-finance-muted">
                        {t(`committee.${row.committee}Short`)}
                      </FinanceTable.Td>
                      <FinanceTable.Td align="center">
                        <Link
                          to={`/request/${row.requestId}`}
                          className="text-xs text-finance-primary hover:underline"
                        >
                          {t('receipts.viewRequest')}
                        </Link>
                      </FinanceTable.Td>
                    </FinanceTable.Row>
                  )
                })}
              </FinanceTable.Body>
            </FinanceTable>
          </div>

          <div className="sm:hidden space-y-2">
            <SelectAllBar
              inset="p-3"
              checked={allSelected}
              indeterminate={selected.size > 0 && !allSelected}
              onChange={toggleAll}
              label={t('receipts.selectAllLoaded', { count: filtered.length })}
            />
            {filtered.map((row) => {
              const key = getRowKey(row)
              return (
                <div
                  key={key}
                  className={cn(
                    'finance-panel flex cursor-pointer items-center gap-3 rounded-lg p-3',
                    selected.has(key) && 'bg-finance-primary-surface'
                  )}
                  onClick={() => toggleOne(key)}
                >
                  <Checkbox
                    checked={selected.has(key)}
                    onChange={() => toggleOne(key)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={row.receipt.fileName}
                  />
                  <ReceiptThumb
                    url={row.receipt.url || row.receipt.driveUrl || ''}
                    fileName={row.receipt.fileName}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-finance-text">
                      {row.receipt.fileName}
                    </p>
                    <p className="text-xs text-finance-body">
                      {row.payee} &middot; {row.requestDate}
                    </p>
                    <p className="text-xs text-finance-muted">
                      {t(`committee.${row.committee}Short`)}
                      {' · '}
                      <Link
                        to={`/request/${row.requestId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-finance-primary hover:underline"
                      >
                        {t('receipts.viewRequest')}
                      </Link>
                    </p>
                  </div>
                </div>
              )
            })}
          </div>

          <InfiniteScrollSentinel
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            fetchNextPage={fetchNextPage}
            failed={isFetchNextPageError}
          />
        </>
      )}
      <DecisionBarSpacer />
    </Layout>
  )
}
