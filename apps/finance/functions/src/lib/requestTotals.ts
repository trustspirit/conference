/**
 * 신청서 합계의 서버 측 재계산. 합계는 클라이언트가 create 시 직접 쓰는 값이고
 * 보안 규칙으로는 배열 합을 검증할 수 없어서, 생성 직후 서버가 items 로 다시 맞춘다.
 * 승인 권한 기준(directorApprovalThreshold)과 예산 집계가 이 값을 쓴다.
 */

interface TotalsItem {
  amount?: unknown
  currency?: unknown
}

export interface RequestTotals {
  totalAmount: number
  /** USD 합이 0이면 undefined — 문서에 필드를 두지 않는다. */
  totalAmountUsd?: number
}

function amountOf(item: TotalsItem): number {
  return typeof item?.amount === 'number' && Number.isFinite(item.amount) ? item.amount : 0
}

/** 클라이언트의 sumByCurrency 와 같은 순서로 더해 부동소수 결과까지 일치시킨다. */
export function computeRequestTotals(items: TotalsItem[] | null | undefined): RequestTotals {
  let krw = 0
  let usd = 0
  for (const item of items ?? []) {
    if (item?.currency === 'USD') usd += amountOf(item)
    else krw += amountOf(item)
  }
  return usd > 0 ? { totalAmount: krw, totalAmountUsd: usd } : { totalAmount: krw }
}

/** 저장된 합계가 items 와 다르면 고쳐 쓸 값을, 같으면 null 을 돌려준다. */
export function totalsCorrection(data: {
  items?: TotalsItem[] | null
  totalAmount?: unknown
  totalAmountUsd?: unknown
}): RequestTotals | null {
  const expected = computeRequestTotals(data.items)
  const storedUsd = data.totalAmountUsd ?? undefined
  if (data.totalAmount === expected.totalAmount && storedUsd === expected.totalAmountUsd) {
    return null
  }
  return expected
}
