// @vitest-environment node
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing'
import { readFileSync } from 'fs'
import { setDoc, doc, getDoc } from 'firebase/firestore'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'finance-role-labels-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 }
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore()
    await setDoc(doc(d, 'users/pending'), { systemRole: 'member', assignedProjectCount: 0 })
    await setDoc(doc(d, 'users/member'), { systemRole: 'member', assignedProjectCount: 1 })
    await setDoc(doc(d, 'users/sysAdmin'), { systemRole: 'admin', assignedProjectCount: 0 })
    await setDoc(doc(d, 'users/superAdmin'), { systemRole: 'super_admin', assignedProjectCount: 0 })
    await setDoc(doc(d, 'config/roleLabels'), { ko: { admin: '총무' } })
  })
})

const ref = (uid: string) => doc(env.authenticatedContext(uid).firestore(), 'config/roleLabels')
const valid = { ko: { admin: '총무', super_admin: '시스템' }, en: { user: 'Guest', executive: '' } }

describe('config/roleLabels rules', () => {
  it('lets any signed-in user read, including pending users', async () => {
    await assertSucceeds(getDoc(ref('pending')))
    await assertSucceeds(getDoc(ref('member')))
  })

  it('denies unauthenticated read', async () => {
    const anon = doc(env.unauthenticatedContext().firestore(), 'config/roleLabels')
    await assertFails(getDoc(anon))
  })

  it('lets super_admin write a valid doc', async () => {
    await assertSucceeds(setDoc(ref('superAdmin'), valid))
    await assertSucceeds(setDoc(ref('superAdmin'), {}))
    await assertSucceeds(setDoc(ref('superAdmin'), { ko: { user: 'a'.repeat(20) } }))
  })

  it('denies system admin and members', async () => {
    await assertFails(setDoc(ref('sysAdmin'), valid))
    await assertFails(setDoc(ref('member'), valid))
    await assertFails(setDoc(ref('pending'), valid))
  })

  it('denies unknown role keys', async () => {
    await assertFails(setDoc(ref('superAdmin'), { ko: { owner: 'x' } }))
  })

  it('denies non-string and over-long names', async () => {
    await assertFails(setDoc(ref('superAdmin'), { ko: { admin: 5 } }))
    await assertFails(setDoc(ref('superAdmin'), { ko: { admin: 'a'.repeat(21) } }))
    await assertFails(setDoc(ref('superAdmin'), { ko: { admin: 'a'.repeat(500) } }))
  })

  it('denies extra top-level keys and non-map languages', async () => {
    await assertFails(setDoc(ref('superAdmin'), { ko: {}, fr: {} }))
    await assertFails(setDoc(ref('superAdmin'), { ko: 'admin' }))
  })
})
