import { describe, expect, it } from 'vitest'
import { canReadStoragePath, isValidUploadTarget } from './storageAccess'

const projects = [
  { id: 'A', memberRoles: { staffA: 'finance_ops', userA: 'user', both: 'user' } },
  { id: 'B', memberRoles: { staffB: 'approver_ops', userB: 'user', both: 'user' } }
]
const ctx = (uid: string, systemRole: string | null = 'member') => ({ uid, systemRole, projects })

describe('canReadStoragePath', () => {
  it('lets members read their own project receipts and route maps', () => {
    expect(canReadStoragePath(ctx('userA'), 'receipts/A/operations/1_x.jpg')).toBe(true)
    expect(canReadStoragePath(ctx('userA'), 'routemaps/A/operations/1_route.png')).toBe(true)
  })

  it('blocks staff of one project from another project receipts', () => {
    expect(canReadStoragePath(ctx('staffA'), 'receipts/B/operations/1_x.jpg')).toBe(false)
  })

  it('lets system staff read anything', () => {
    expect(canReadStoragePath(ctx('x', 'super_admin'), 'receipts/B/a/1')).toBe(true)
    expect(canReadStoragePath(ctx('x', 'admin'), 'bankbook/userB/1')).toBe(true)
  })

  it('lets owners read their own bank book', () => {
    expect(canReadStoragePath(ctx('userB'), 'bankbook/userB/1_b.jpg')).toBe(true)
    expect(canReadStoragePath(ctx('userB'), 'vendor-bankbook/userB/1_b.jpg')).toBe(true)
  })

  it('lets staff read bank books only of payees in their projects', () => {
    expect(canReadStoragePath(ctx('staffA'), 'bankbook/userA/1')).toBe(true)
    expect(canReadStoragePath(ctx('staffA'), 'bankbook/both/1')).toBe(true)
    expect(canReadStoragePath(ctx('staffA'), 'bankbook/userB/1')).toBe(false)
  })

  it('lets staff read bank books of payees who left but filed a request in their project', () => {
    const left = { ...ctx('staffA'), ownerRequestProjectIds: ['A'] }
    expect(canReadStoragePath(left, 'bankbook/gone/1')).toBe(true)
    const elsewhere = { ...ctx('staffA'), ownerRequestProjectIds: ['B'] }
    expect(canReadStoragePath(elsewhere, 'bankbook/gone/1')).toBe(false)
  })

  it('lets staff, not plain members, read legacy receipts outside any project', () => {
    expect(canReadStoragePath(ctx('staffA'), 'receipts/default/operations/1_x.jpg')).toBe(true)
    expect(canReadStoragePath(ctx('userA'), 'receipts/default/operations/1_x.jpg')).toBe(false)
  })

  it('does not let plain members read other members bank books', () => {
    expect(canReadStoragePath(ctx('userA'), 'bankbook/both/1')).toBe(false)
  })

  it('denies unknown prefixes', () => {
    expect(canReadStoragePath(ctx('userA'), 'other/A/1')).toBe(false)
  })
})

describe('isValidUploadTarget', () => {
  it('requires a project role and a known committee', () => {
    expect(isValidUploadTarget('user', 'operations')).toBe(true)
    expect(isValidUploadTarget(null, 'operations')).toBe(false)
    expect(isValidUploadTarget('user', 'evil/../x')).toBe(false)
    expect(isValidUploadTarget('user', undefined)).toBe(false)
  })
})
