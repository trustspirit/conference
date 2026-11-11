import type { Conference } from '../types'

/**
 * 대회가 마감되었는지 확인합니다.
 * - `isClosed`가 true이면 수동 마감
 * - `deadline`이 지났으면 자동 마감
 */
export function isConferenceClosed(conference: Conference | null | undefined): boolean {
  if (!conference) return false
  if (conference.isClosed) return true
  if (conference.deadline && conference.deadline < new Date()) return true
  return false
}

const DEADLINE_TIME_ZONE = 'Asia/Seoul'

/**
 * `<input type="date">` 값(YYYY-MM-DD)을 마감 시각으로 변환합니다.
 * 마감일 당일은 끝까지 신청할 수 있어야 하므로 한국 시간 기준 그날의 마지막 순간으로 저장합니다.
 * (`new Date('YYYY-MM-DD')`는 UTC 자정 = 한국 시간 오전 9시가 되어 당일 아침에 마감됩니다.)
 */
export function deadlineFromDateInput(value: string): Date | null {
  if (!value) return null
  const date = new Date(`${value}T23:59:59.999+09:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** 마감 시각을 `<input type="date">` 값(한국 날짜, YYYY-MM-DD)으로 변환합니다. */
export function deadlineToDateInput(deadline: Date | null | undefined): string {
  if (!deadline) return ''
  // sv-SE 로케일은 YYYY-MM-DD 형식으로 출력합니다.
  return deadline.toLocaleDateString('sv-SE', { timeZone: DEADLINE_TIME_ZONE })
}

/** 보는 사람의 시간대와 무관하게 한국 날짜로 마감일을 표시합니다. */
export function formatDeadline(deadline: Date): string {
  return deadline.toLocaleDateString(undefined, { timeZone: DEADLINE_TIME_ZONE })
}
