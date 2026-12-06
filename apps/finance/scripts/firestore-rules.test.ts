// @vitest-environment node
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing'
import { readFileSync } from 'fs'
import {
  setDoc,
  deleteField,
  doc,
  updateDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where
} from 'firebase/firestore'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'finance-rules-test',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080
    }
  })
})

afterAll(async () => {
  await env.cleanup()
})
beforeEach(async () => {
  await env.clearFirestore()
})

async function seed(env: RulesTestEnvironment, fn: (db: any) => Promise<void>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await fn(ctx.firestore())
  })
}

describe('firestore.rules — new-shape', () => {
  it('approver_ops in project A cannot approve request in project B', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/userA'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/projA'), {
        memberRoles: { userA: 'approver_ops' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'projects/projB'), {
        memberRoles: {},
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'projB',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' }
      })
    })
    const ctx = env.authenticatedContext('userA')
    await assertFails(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'approved',
        approvedBy: { uid: 'userA' },
        approvedAt: new Date(),
        approvalSignature: 'x'
      })
    )
  })

  it('approver_ops in project A can approve request in project A', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/userA'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/projA'), {
        memberRoles: { userA: 'approver_ops' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'projA',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' }
      })
    })
    const ctx = env.authenticatedContext('userA')
    await assertSucceeds(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'approved',
        approvedBy: { uid: 'userA' },
        approvedAt: new Date(),
        approvalSignature: 'x'
      })
    )
  })

  it('super_admin succeeds even without memberRoles entry', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/su'), { systemRole: 'super_admin' })
      await setDoc(doc(db, 'projects/p1'), { memberRoles: {}, directorApprovalThreshold: 100000 })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 1000,
        requestedBy: { uid: 'someone' }
      })
    })
    const ctx = env.authenticatedContext('su')
    await assertSucceeds(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'approved',
        approvedBy: { uid: 'su' },
        approvedAt: new Date(),
        approvalSignature: 'x'
      })
    )
  })

  it('project admin can edit memberRoles; other project admin cannot', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/adminA'), { systemRole: 'admin' })
      await setDoc(doc(db, 'users/adminB'), { systemRole: 'admin' })
      // Added accounts must be active (or have requested the project).
      await setDoc(doc(db, 'users/someuser'), { systemRole: 'member', assignedProjectCount: 1 })
      await setDoc(doc(db, 'projects/projA'), { memberRoles: { adminA: 'admin' } })
      await setDoc(doc(db, 'projects/projB'), { memberRoles: { adminB: 'admin' } })
    })
    await assertSucceeds(
      updateDoc(doc(env.authenticatedContext('adminA').firestore(), 'projects/projA'), {
        'memberRoles.someuser': 'user'
      })
    )
    await assertFails(
      updateDoc(doc(env.authenticatedContext('adminA').firestore(), 'projects/projB'), {
        'memberRoles.someuser': 'user'
      })
    )
  })

  it('regular user cannot edit own systemRole', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/u1'), { systemRole: 'member' })
    })
    await assertFails(
      updateDoc(doc(env.authenticatedContext('u1').firestore(), 'users/u1'), {
        systemRole: 'admin'
      })
    )
  })

  it('non-member CANNOT create a request in a project they do not belong to', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/userX'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/projA'), {
        memberRoles: {}, // userX not in
        directorApprovalThreshold: 100000
      })
    })
    const ctx = env.authenticatedContext('userX')
    await assertFails(
      setDoc(doc(ctx.firestore(), 'requests/r-new'), {
        projectId: 'projA',
        status: 'pending',
        committee: 'operations',
        totalAmount: 1000,
        requestedBy: { uid: 'userX' },
        approvedBy: null,
        approvalSignature: null,
        reviewedBy: null
      })
    )
  })

  it("non-executive director CANNOT approve another director's request", async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/dirA'), { systemRole: 'member' })
      await setDoc(doc(db, 'users/dirB'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { dirA: 'session_director', dirB: 'session_director' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'dirA' }
      })
    })
    // dirB (also session_director) tries to approve dirA's request → should DENY
    const ctx = env.authenticatedContext('dirB')
    await assertFails(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'approved',
        approvedBy: { uid: 'dirB' },
        approvedAt: new Date(),
        approvalSignature: 'x'
      })
    )
  })

  it('rejecting a reviewed request CAN clear the review and approval fields', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/appr'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { appr: 'approver_ops' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' },
        reviewedBy: { uid: 'fin' },
        reviewedAt: new Date(),
        approvedBy: null,
        approvedAt: null,
        approvalSignature: null
      })
    })
    const ctx = env.authenticatedContext('appr')
    await assertSucceeds(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'rejected',
        reviewedBy: null,
        reviewedAt: null,
        approvedBy: null,
        approvedAt: null,
        approvalSignature: null,
        rejectedBy: { uid: 'appr' },
        rejectedAt: new Date(),
        rejectionReason: 'over budget'
      })
    )
  })

  it('rejecting CANNOT leave the request looking reviewed', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/appr'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { appr: 'approver_ops' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' },
        reviewedBy: { uid: 'fin' },
        reviewedAt: new Date(),
        approvedBy: null,
        approvedAt: null,
        approvalSignature: null
      })
    })
    const ctx = env.authenticatedContext('appr')
    // The old shape: rejecter written into approvedBy, review left standing.
    await assertFails(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'rejected',
        approvedBy: { uid: 'appr' },
        approvedAt: new Date(),
        approvalSignature: null,
        rejectionReason: 'over budget'
      })
    )
  })

  it('rejecting CANNOT attribute the rejection to somebody else', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/appr'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { appr: 'approver_ops' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' },
        reviewedBy: { uid: 'fin' },
        reviewedAt: new Date(),
        approvedBy: null,
        approvedAt: null,
        approvalSignature: null
      })
    })
    const ctx = env.authenticatedContext('appr')
    await assertFails(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'rejected',
        reviewedBy: null,
        reviewedAt: null,
        approvedBy: null,
        approvedAt: null,
        approvalSignature: null,
        rejectedBy: { uid: 'someone-else' },
        rejectedAt: new Date(),
        rejectionReason: 'over budget'
      })
    )
  })

  it('rejecting CANNOT write extra fields beyond the rejection shape', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/appr'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { appr: 'approver_ops' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' },
        reviewedBy: { uid: 'fin' },
        reviewedAt: new Date(),
        approvedBy: null,
        approvedAt: null,
        approvalSignature: null
      })
    })
    const ctx = env.authenticatedContext('appr')
    // The rejection shape is closed: a rejection records who and why, nothing
    // else. Smuggling in another key must be refused.
    await assertFails(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'rejected',
        reviewedBy: null,
        reviewedAt: null,
        approvedBy: null,
        approvedAt: null,
        approvalSignature: null,
        rejectedBy: { uid: 'appr' },
        rejectedAt: new Date(),
        rejectionReason: 'over budget',
        totalAmount: 1
      })
    )
  })

  it('force rejecting an approved request CAN clear the approval fields', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/fin'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { fin: 'finance_prep' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'approved',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' },
        reviewedBy: { uid: 'rev' },
        reviewedAt: new Date(),
        approvedBy: { uid: 'appr' },
        approvedAt: new Date(),
        approvalSignature: 'sig'
      })
    })
    const ctx = env.authenticatedContext('fin')
    await assertSucceeds(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'force_rejected',
        reviewedBy: null,
        reviewedAt: null,
        approvedBy: null,
        approvedAt: null,
        approvalSignature: null,
        rejectedBy: { uid: 'fin' },
        rejectedAt: new Date(),
        rejectionReason: 'duplicate'
      })
    )
  })

  it('reviewing a pending request still works and is unaffected', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/fin'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { fin: 'finance_ops' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'pending',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' }
      })
    })
    const ctx = env.authenticatedContext('fin')
    await assertSucceeds(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'reviewed',
        reviewedBy: { uid: 'fin' },
        reviewedAt: new Date()
      })
    )
  })

  it('reviewing or approving CANNOT record somebody else as the actor', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/fin'), { systemRole: 'member' })
      await setDoc(doc(db, 'users/appr'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { fin: 'finance_ops', appr: 'approver_ops' },
        directorApprovalThreshold: 100000
      })
      const base = {
        projectId: 'p1',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'someone' }
      }
      await setDoc(doc(db, 'requests/pending'), { ...base, status: 'pending' })
      await setDoc(doc(db, 'requests/reviewed'), { ...base, status: 'reviewed' })
    })
    await assertFails(
      updateDoc(doc(env.authenticatedContext('fin').firestore(), 'requests/pending'), {
        status: 'reviewed',
        reviewedBy: { uid: 'appr' },
        reviewedAt: new Date()
      })
    )
    await assertFails(
      updateDoc(doc(env.authenticatedContext('appr').firestore(), 'requests/reviewed'), {
        status: 'approved',
        approvedBy: { uid: 'fin' },
        approvedAt: new Date(),
        approvalSignature: 'x'
      })
    )
  })

  it("executive CAN approve a director's request", async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/dirA'), { systemRole: 'member' })
      await setDoc(doc(db, 'users/exec'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { dirA: 'session_director', exec: 'executive' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'dirA' }
      })
    })
    const ctx = env.authenticatedContext('exec')
    await assertSucceeds(
      updateDoc(doc(ctx.firestore(), 'requests/r1'), {
        status: 'approved',
        approvedBy: { uid: 'exec' },
        approvedAt: new Date(),
        approvalSignature: 'x'
      })
    )
  })
})

describe('users/{uid} — self-registration and directory access', () => {
  it('a new account CAN create its own doc as a plain member', async () => {
    const db = env.authenticatedContext('newbie').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/newbie'), {
        uid: 'newbie',
        systemRole: 'member',
        assignedProjectCount: 0
      })
    )
  })

  it('a new account CAN omit assignedProjectCount', async () => {
    const db = env.authenticatedContext('newbie').firestore()
    await assertSucceeds(setDoc(doc(db, 'users/newbie'), { uid: 'newbie', systemRole: 'member' }))
  })

  it('a new account CANNOT create itself as super_admin or admin', async () => {
    const db = env.authenticatedContext('newbie').firestore()
    await assertFails(
      setDoc(doc(db, 'users/newbie'), {
        systemRole: 'super_admin',
        assignedProjectCount: 0
      })
    )
    await assertFails(
      setDoc(doc(db, 'users/newbie'), {
        systemRole: 'admin',
        assignedProjectCount: 0
      })
    )
    await assertFails(setDoc(doc(db, 'users/newbie'), { assignedProjectCount: 0 }))
  })

  it('a new account CANNOT pre-assign itself to a project', async () => {
    const db = env.authenticatedContext('newbie').firestore()
    await assertFails(
      setDoc(doc(db, 'users/newbie'), {
        systemRole: 'member',
        assignedProjectCount: 1
      })
    )
  })

  it('a new account CANNOT create a doc for another uid', async () => {
    const db = env.authenticatedContext('newbie').firestore()
    await assertFails(
      setDoc(doc(db, 'users/other'), {
        systemRole: 'member',
        assignedProjectCount: 0
      })
    )
  })

  it('a pending sign-up can read only its own doc', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/pending'), { systemRole: 'member', assignedProjectCount: 0 })
      await setDoc(doc(db, 'users/victim'), {
        systemRole: 'member',
        assignedProjectCount: 1,
        bankAccount: '123-456'
      })
    })
    const db = env.authenticatedContext('pending').firestore()
    await assertSucceeds(getDoc(doc(db, 'users/pending')))
    await assertFails(getDoc(doc(db, 'users/victim')))
    await assertFails(getDocs(collection(db, 'users')))
  })

  it('an account with no user doc can probe its own doc but not the directory', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/victim'), { systemRole: 'member', assignedProjectCount: 1 })
    })
    const db = env.authenticatedContext('ghost').firestore()
    await assertSucceeds(getDoc(doc(db, 'users/ghost')))
    await assertFails(getDoc(doc(db, 'users/victim')))
  })

  it('an assigned member and a system admin can read the directory', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/member'), { systemRole: 'member', assignedProjectCount: 2 })
      await setDoc(doc(db, 'users/sysadmin'), { systemRole: 'admin', assignedProjectCount: 0 })
      await setDoc(doc(db, 'users/victim'), { systemRole: 'member', assignedProjectCount: 1 })
    })
    await assertSucceeds(
      getDoc(doc(env.authenticatedContext('member').firestore(), 'users/victim'))
    )
    await assertSucceeds(
      getDocs(collection(env.authenticatedContext('member').firestore(), 'users'))
    )
    await assertSucceeds(
      getDocs(collection(env.authenticatedContext('sysadmin').firestore(), 'users'))
    )
  })
})

describe('requests — read scope', () => {
  async function seedReadScope() {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/plain'), { systemRole: 'member', assignedProjectCount: 1 })
      await setDoc(doc(db, 'users/owner'), { systemRole: 'member', assignedProjectCount: 1 })
      await setDoc(doc(db, 'users/fin'), { systemRole: 'member', assignedProjectCount: 1 })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { plain: 'user', owner: 'user', fin: 'finance_prep' },
        directorApprovalThreshold: 100000
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'pending',
        committee: 'operations',
        totalAmount: 1000,
        requestedBy: { uid: 'owner' }
      })
    })
  }

  it("a plain member CANNOT read another member's request", async () => {
    await seedReadScope()
    const db = env.authenticatedContext('plain').firestore()
    await assertFails(getDoc(doc(db, 'requests/r1')))
    await assertFails(getDocs(query(collection(db, 'requests'), where('projectId', '==', 'p1'))))
  })

  it('the requester CAN read and list their own requests', async () => {
    await seedReadScope()
    const db = env.authenticatedContext('owner').firestore()
    await assertSucceeds(getDoc(doc(db, 'requests/r1')))
    await assertSucceeds(
      getDocs(
        query(
          collection(db, 'requests'),
          where('projectId', '==', 'p1'),
          where('requestedBy.uid', '==', 'owner')
        )
      )
    )
  })

  it('project staff CAN list every request in the project', async () => {
    await seedReadScope()
    const db = env.authenticatedContext('fin').firestore()
    await assertSucceeds(getDocs(query(collection(db, 'requests'), where('projectId', '==', 'p1'))))
  })
})

describe('requests — amount guards', () => {
  async function seedUsdRequest(
    usdToKrwRate?: number,
    totalAmountUsd = 5000,
    extra: Record<string, unknown> = {}
  ) {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/appr'), { systemRole: 'member', assignedProjectCount: 1 })
      await setDoc(doc(db, 'users/dir'), { systemRole: 'member', assignedProjectCount: 1 })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { appr: 'approver_ops', dir: 'session_director' },
        directorApprovalThreshold: 100000,
        ...(usdToKrwRate !== undefined && { usdToKrwRate })
      })
      await setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 10000,
        totalAmountUsd,
        requestedBy: { uid: 'someone' },
        ...extra
      })
    })
  }
  const approval = (uid: string) => ({
    status: 'approved',
    approvedBy: { uid },
    approvedAt: new Date(),
    approvalSignature: 'x'
  })

  it('a basic approver CANNOT approve a USD request when the conference has no rate', async () => {
    await seedUsdRequest()
    const db = env.authenticatedContext('appr').firestore()
    await assertFails(updateDoc(doc(db, 'requests/r1'), approval('appr')))
  })

  it('a basic approver CAN approve a USD request whose KRW equivalent is within the threshold', async () => {
    await seedUsdRequest(1000, 90)
    const db = env.authenticatedContext('appr').firestore()
    await assertSucceeds(updateDoc(doc(db, 'requests/r1'), approval('appr')))
  })

  it('a basic approver CANNOT approve a USD request whose KRW equivalent is over the threshold', async () => {
    await seedUsdRequest(1000, 91)
    const db = env.authenticatedContext('appr').firestore()
    await assertFails(updateDoc(doc(db, 'requests/r1'), approval('appr')))
  })

  it('ignores a rate stored on the request itself', async () => {
    await seedUsdRequest(undefined, 90, { usdToKrwRate: 1000 })
    const db = env.authenticatedContext('appr').firestore()
    await assertFails(updateDoc(doc(db, 'requests/r1'), approval('appr')))
  })

  it('a threshold of 0 lets a basic approver approve any amount', async () => {
    await seedUsdRequest(undefined, 0)
    await seed(env, async (db) => {
      await updateDoc(doc(db, 'projects/p1'), { directorApprovalThreshold: 0 })
      await updateDoc(doc(db, 'requests/r1'), { totalAmount: 5_000_000 })
    })
    const db = env.authenticatedContext('appr').firestore()
    await assertSucceeds(updateDoc(doc(db, 'requests/r1'), approval('appr')))
  })

  it('without a threshold field a basic approver approves up to the 600000 default', async () => {
    await seedUsdRequest(undefined, 0)
    await seed(env, async (db) => {
      await setDoc(doc(db, 'projects/p1'), { memberRoles: { appr: 'approver_ops' } })
      await updateDoc(doc(db, 'requests/r1'), { totalAmount: 600_000 })
      await setDoc(doc(db, 'requests/r2'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 600_001,
        requestedBy: { uid: 'someone' }
      })
    })
    const db = env.authenticatedContext('appr').firestore()
    await assertSucceeds(updateDoc(doc(db, 'requests/r1'), approval('appr')))
    await assertFails(updateDoc(doc(db, 'requests/r2'), approval('appr')))
  })

  it('a director CAN approve a request carrying a USD amount', async () => {
    await seedUsdRequest()
    const db = env.authenticatedContext('dir').firestore()
    await assertSucceeds(updateDoc(doc(db, 'requests/r1'), approval('dir')))
  })

  it('create is denied in a soft-deleted project', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/u1'), { systemRole: 'member', assignedProjectCount: 1 })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { u1: 'user' },
        directorApprovalThreshold: 100000,
        isActive: false,
        deletedAt: new Date()
      })
    })
    const db = env.authenticatedContext('u1').firestore()
    await assertFails(
      setDoc(doc(db, 'requests/r1'), {
        projectId: 'p1',
        status: 'pending',
        committee: 'operations',
        requestedBy: { uid: 'u1' },
        approvedBy: null,
        approvalSignature: null,
        reviewedBy: null,
        items: [{ description: 'x', budgetCode: 5100, amount: 1000 }],
        totalAmount: 1000
      })
    )
  })

  it('create requires totals that match the items', async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/u1'), { systemRole: 'member', assignedProjectCount: 1 })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { u1: 'user' },
        directorApprovalThreshold: 100000
      })
    })
    const db = env.authenticatedContext('u1', { email: 'u1@x.com' }).firestore()
    const base = {
      projectId: 'p1',
      status: 'pending',
      committee: 'operations',
      requestedBy: { uid: 'u1', email: 'u1@x.com' },
      approvedBy: null,
      approvalSignature: null,
      reviewedBy: null
    }
    const krw = (amount: number) => ({ description: 'x', budgetCode: 5100, amount })
    const usd = (amount: number) => ({ ...krw(amount), currency: 'USD' })

    await assertSucceeds(
      setDoc(doc(db, 'requests/krw'), {
        ...base,
        items: [krw(1000), { ...krw(2500), currency: 'KRW' }],
        totalAmount: 3500
      })
    )
    await assertSucceeds(
      setDoc(doc(db, 'requests/usd-mixed-types'), {
        ...base,
        items: [usd(10), usd(10.5), usd(0.1), usd(0.2)],
        totalAmount: 0,
        totalAmountUsd: 10 + 10.5 + 0.1 + 0.2
      })
    )
    await assertSucceeds(
      setDoc(doc(db, 'requests/usd-int-total'), {
        ...base,
        items: [usd(10.5), usd(10.5)],
        totalAmount: 0,
        totalAmountUsd: 21
      })
    )
    await assertSucceeds(
      setDoc(doc(db, 'requests/mixed'), {
        ...base,
        items: [krw(1000), usd(12.5)],
        totalAmount: 1000,
        totalAmountUsd: 12.5
      })
    )
    await assertSucceeds(
      setDoc(doc(db, 'requests/ten-items'), {
        ...base,
        items: Array.from({ length: 10 }, () => krw(100)),
        totalAmount: 1000
      })
    )

    // understated KRW total — would slip under the approval threshold
    await assertFails(
      setDoc(doc(db, 'requests/understated'), {
        ...base,
        items: [krw(5_000_000)],
        totalAmount: 100
      })
    )
    // USD items with the USD total left out — would look like a KRW 0 request
    await assertFails(
      setDoc(doc(db, 'requests/hidden-usd'), {
        ...base,
        items: [usd(900)],
        totalAmount: 0
      })
    )
    await assertFails(
      setDoc(doc(db, 'requests/understated-usd'), {
        ...base,
        items: [usd(900)],
        totalAmount: 0,
        totalAmountUsd: 9
      })
    )
    await assertFails(
      setDoc(doc(db, 'requests/overstated'), {
        ...base,
        items: [krw(1000)],
        totalAmount: 2000
      })
    )
    await assertFails(
      setDoc(doc(db, 'requests/forged-email'), {
        ...base,
        requestedBy: { uid: 'u1', email: 'victim@x.com' },
        items: [krw(1000)],
        totalAmount: 1000
      })
    )
    await assertFails(setDoc(doc(db, 'requests/no-items'), { ...base, totalAmount: 0 }))
    await assertFails(
      setDoc(doc(db, 'requests/empty-items'), {
        ...base,
        items: [],
        totalAmount: 0
      })
    )
    await assertFails(
      setDoc(doc(db, 'requests/eleven-items'), {
        ...base,
        items: Array.from({ length: 11 }, () => krw(100)),
        totalAmount: 1100
      })
    )
    await assertFails(
      setDoc(doc(db, 'requests/string-total'), {
        ...base,
        items: [krw(1000)],
        totalAmount: '1000'
      })
    )
  })
})

describe('firestore.rules — settlement status', () => {
  beforeEach(async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/fin'), { systemRole: 'member' })
      await setDoc(doc(db, 'users/su'), { systemRole: 'super_admin' })
      await setDoc(doc(db, 'projects/p1'), { memberRoles: { fin: 'finance_prep' } })
      await setDoc(doc(db, 'requests/approved'), {
        projectId: 'p1',
        status: 'approved',
        requestedBy: { uid: 'someone' }
      })
      await setDoc(doc(db, 'requests/legacy'), {
        projectId: 'p1',
        status: 'settled',
        settlementId: 's1',
        requestedBy: { uid: 'someone' }
      })
    })
  })

  it('settle may change only status', async () => {
    const ref = doc(env.authenticatedContext('fin').firestore(), 'requests/approved')
    await assertFails(updateDoc(ref, { status: 'settled', settlementId: 's1' }))
    await assertSucceeds(updateDoc(ref, { status: 'settled' }))
  })

  it('revert clears a legacy settlementId', async () => {
    const ref = doc(env.authenticatedContext('su').firestore(), 'requests/legacy')
    await assertSucceeds(updateDoc(ref, { status: 'approved', settlementId: deleteField() }))
  })
})

describe('firestore.rules — settlement read scope', () => {
  beforeEach(async () => {
    await seed(env, async (db) => {
      await setDoc(doc(db, 'users/ops'), { systemRole: 'member' })
      await setDoc(doc(db, 'users/exec'), { systemRole: 'member' })
      await setDoc(doc(db, 'projects/p1'), {
        memberRoles: { ops: 'approver_ops', exec: 'executive' }
      })
      await setDoc(doc(db, 'settlements/sOps'), { projectId: 'p1', committee: 'operations' })
      await setDoc(doc(db, 'settlements/sPrep'), { projectId: 'p1', committee: 'preparation' })
    })
  })

  it('a committee approver reads only their committee', async () => {
    const db = env.authenticatedContext('ops').firestore()
    await assertSucceeds(getDoc(doc(db, 'settlements/sOps')))
    await assertFails(getDoc(doc(db, 'settlements/sPrep')))
    await assertSucceeds(
      getDocs(
        query(
          collection(db, 'settlements'),
          where('projectId', '==', 'p1'),
          where('committee', '==', 'operations')
        )
      )
    )
    await assertFails(getDocs(query(collection(db, 'settlements'), where('projectId', '==', 'p1'))))
  })

  it('the executive reads every committee', async () => {
    const db = env.authenticatedContext('exec').firestore()
    await assertSucceeds(getDoc(doc(db, 'settlements/sPrep')))
    await assertSucceeds(
      getDocs(query(collection(db, 'settlements'), where('projectId', '==', 'p1')))
    )
  })
})
