// @vitest-environment node
// A system admin (users.systemRole == 'admin') is a conference admin in every
// conference they are a member of, whatever their stored memberRoles value.
// Non-members and regular members gain nothing.
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing'
import { readFileSync } from 'fs'
import { setDoc, doc, updateDoc, getDoc, deleteField } from 'firebase/firestore'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'finance-sysadmin-role-rules-test',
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
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users/sysMember'), { systemRole: 'admin', assignedProjectCount: 1 })
    await setDoc(doc(db, 'users/sysOutsider'), { systemRole: 'admin', assignedProjectCount: 0 })
    await setDoc(doc(db, 'users/plain'), { systemRole: 'member', assignedProjectCount: 1 })
    await setDoc(doc(db, 'users/director'), { systemRole: 'member', assignedProjectCount: 1 })
    await setDoc(doc(db, 'users/approver'), { systemRole: 'member', assignedProjectCount: 1 })
    await setDoc(doc(db, 'users/sysDirector'), { systemRole: 'admin', assignedProjectCount: 1 })
    await setDoc(doc(db, 'users/newcomer'), { systemRole: 'member', assignedProjectCount: 2 })
    await setDoc(doc(db, 'projects/p1'), {
      name: 'Conf',
      isActive: true,
      directorApprovalThreshold: 100000,
      memberRoles: {
        sysMember: 'user',
        plain: 'user',
        director: 'session_director',
        approver: 'approver_ops',
        sysDirector: 'session_director'
      }
    })
    await setDoc(doc(db, 'requests/r1'), {
      projectId: 'p1',
      status: 'reviewed',
      committee: 'operations',
      totalAmount: 50000,
      requestedBy: { uid: 'plain' }
    })
    await setDoc(doc(db, 'settlements/s1'), { projectId: 'p1' })
  })
})

const fs = (uid: string) => env.authenticatedContext(uid).firestore()
const approve = (uid: string, requestId = 'r1') =>
  updateDoc(doc(fs(uid), `requests/${requestId}`), {
    status: 'approved',
    approvedBy: { uid },
    approvedAt: new Date(),
    approvalSignature: 'sig'
  })

describe('system admin acts as conference admin where assigned', () => {
  it('a system-admin member stored as user CAN update project settings', async () => {
    await assertSucceeds(updateDoc(doc(fs('sysMember'), 'projects/p1'), { name: 'Renamed' }))
  })

  it('a system-admin member stored as user CAN change member roles and add members', async () => {
    await assertSucceeds(
      updateDoc(doc(fs('sysMember'), 'projects/p1'), {
        'memberRoles.plain': 'finance_prep',
        'memberRoles.newcomer': 'user'
      })
    )
  })

  it('only a system admin may soft-delete or restore a project', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/confAdmin'), {
        systemRole: 'member',
        assignedProjectCount: 1
      })
      await updateDoc(doc(ctx.firestore(), 'projects/p1'), { 'memberRoles.confAdmin': 'admin' })
    })
    await assertFails(
      updateDoc(doc(fs('confAdmin'), 'projects/p1'), { isActive: false, deletedAt: new Date() })
    )
    await assertSucceeds(
      updateDoc(doc(fs('sysMember'), 'projects/p1'), { isActive: false, deletedAt: new Date() })
    )
    await assertFails(
      updateDoc(doc(fs('confAdmin'), 'projects/p1'), { isActive: true, deletedAt: deleteField() })
    )
    await assertFails(updateDoc(doc(fs('confAdmin'), 'projects/p1'), { isActive: true }))
    await assertSucceeds(
      updateDoc(doc(fs('sysMember'), 'projects/p1'), { isActive: true, deletedAt: deleteField() })
    )
    await assertFails(updateDoc(doc(fs('confAdmin'), 'projects/p1'), { isActive: false }))
  })

  it('a closed conference takes only a reopen from its admin', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'projects/p1'), {
        closedAt: new Date(),
        closedBy: { uid: 'sysMember' }
      })
    })
    const project = doc(fs('sysMember'), 'projects/p1')
    await assertFails(updateDoc(project, { name: 'Renamed' }))
    await assertFails(updateDoc(project, { opsBudget: { categories: [] } }))
    await assertSucceeds(updateDoc(project, { closedAt: deleteField(), closedBy: deleteField() }))
  })

  it('a system admin who is NOT a member CANNOT update project settings', async () => {
    await assertFails(updateDoc(doc(fs('sysOutsider'), 'projects/p1'), { name: 'Renamed' }))
    await assertFails(
      updateDoc(doc(fs('sysOutsider'), 'projects/p1'), { 'memberRoles.sysOutsider': 'admin' })
    )
  })

  it('a regular member stored as user CANNOT update project settings', async () => {
    await assertFails(updateDoc(doc(fs('plain'), 'projects/p1'), { name: 'Renamed' }))
    await assertFails(updateDoc(doc(fs('plain'), 'projects/p1'), { 'memberRoles.plain': 'admin' }))
  })

  it('a system-admin member CAN final-approve and read settlements; outsiders and plain members cannot', async () => {
    await assertSucceeds(approve('sysMember'))
    await assertSucceeds(getDoc(doc(fs('sysMember'), 'settlements/s1')))
    await assertFails(getDoc(doc(fs('sysOutsider'), 'settlements/s1')))
    await assertFails(getDoc(doc(fs('plain'), 'settlements/s1')))
  })

  it('a system admin who is NOT a member CANNOT approve or read the project requests', async () => {
    await assertFails(approve('sysOutsider'))
    await assertFails(getDoc(doc(fs('sysOutsider'), 'requests/r1')))
  })

  it('a regular member CANNOT approve', async () => {
    await assertFails(approve('plain'))
  })

  it('a system-admin member CANNOT approve their own request', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'requests/own'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'sysMember' }
      })
    })
    await assertFails(approve('sysMember', 'own'))
  })

  it('a removed system admin loses admin rights in that conference', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'projects/p1'), {
        'memberRoles.sysMember': deleteField()
      })
    })
    await assertFails(updateDoc(doc(fs('sysMember'), 'projects/p1'), { name: 'Renamed' }))
  })

  // Director-filed requests are classified by the REQUESTER's stored role, so a
  // system admin filing as a director still needs an executive/admin approver.
  it("a system admin's own director-filed request still needs an executive or admin", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'requests/dir'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'sysDirector' }
      })
    })
    await assertFails(approve('approver', 'dir'))
    await assertSucceeds(approve('sysMember', 'dir'))
  })

  it('a system-admin member CAN approve a director-filed request', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'requests/dir2'), {
        projectId: 'p1',
        status: 'reviewed',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'director' }
      })
    })
    await assertFails(approve('approver', 'dir2'))
    await assertSucceeds(approve('sysMember', 'dir2'))
  })
  // The request update rule is one long OR chain that calls callerProjectRole
  // many times; the late branches must still fit the 1000-expression budget.
  it('late request-update branches still evaluate (cancel, receipt display sizes)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      for (const uid of ['plain', 'sysMember']) {
        await setDoc(doc(db, `requests/pending-${uid}`), {
          projectId: 'p1',
          status: 'pending',
          committee: 'operations',
          totalAmount: 50000,
          requestedBy: { uid }
        })
      }
      await setDoc(doc(db, 'requests/approved'), {
        projectId: 'p1',
        status: 'approved',
        committee: 'operations',
        totalAmount: 50000,
        requestedBy: { uid: 'director' }
      })
    })
    await assertSucceeds(
      updateDoc(doc(fs('plain'), 'requests/pending-plain'), { status: 'cancelled' })
    )
    await assertSucceeds(
      updateDoc(doc(fs('sysMember'), 'requests/pending-sysMember'), { status: 'cancelled' })
    )
    await assertSucceeds(
      updateDoc(doc(fs('sysMember'), 'requests/approved'), { receiptDisplaySizes: { 0: 'large' } })
    )
    await assertFails(
      updateDoc(doc(fs('plain'), 'requests/approved'), { receiptDisplaySizes: { 0: 'large' } })
    )
    await assertFails(
      updateDoc(doc(fs('sysOutsider'), 'requests/approved'), {
        receiptDisplaySizes: { 0: 'large' }
      })
    )
  })
  it('a system-admin member CAN review a pending request, but not their own', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      for (const [id, uid] of [
        ['p-other', 'plain'],
        ['p-own', 'sysMember']
      ]) {
        await setDoc(doc(db, `requests/${id}`), {
          projectId: 'p1',
          status: 'pending',
          committee: 'preparation',
          totalAmount: 50000,
          requestedBy: { uid }
        })
      }
    })
    const review = (uid: string, id: string) =>
      updateDoc(doc(fs(uid), `requests/${id}`), {
        status: 'reviewed',
        reviewedBy: { uid },
        reviewedAt: new Date()
      })
    await assertSucceeds(review('sysMember', 'p-other'))
    await assertFails(review('sysMember', 'p-own'))
    await assertFails(review('sysOutsider', 'p-own'))
  })
})
