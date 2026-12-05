// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing'
import { readFileSync } from 'fs'
import {
  setDoc,
  doc,
  updateDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  deleteField,
  serverTimestamp,
  FieldPath
} from 'firebase/firestore'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'finance-signup-rules-test',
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
  await seed(env, async (db) => {
    await setDoc(doc(db, 'users/pending'), { systemRole: 'member', assignedProjectCount: 0 })
    await setDoc(doc(db, 'users/active'), { systemRole: 'member', assignedProjectCount: 1 })
    await setDoc(doc(db, 'users/projAdmin'), { systemRole: 'member', assignedProjectCount: 1 })
    await setDoc(doc(db, 'users/plainUser'), { systemRole: 'member', assignedProjectCount: 1 })
    await setDoc(doc(db, 'users/sysAdmin'), { systemRole: 'admin', assignedProjectCount: 0 })
    await setDoc(doc(db, 'users/superAdmin'), {
      systemRole: 'super_admin',
      assignedProjectCount: 0
    })
    await setDoc(doc(db, 'projects/pub'), {
      name: 'Public',
      isActive: true,
      visibility: 'public',
      memberRoles: { projAdmin: 'admin', plainUser: 'user' }
    })
    await setDoc(doc(db, 'projects/pub2'), {
      name: 'Public 2',
      isActive: true,
      visibility: 'public',
      memberRoles: { projAdmin: 'admin' }
    })
    await setDoc(doc(db, 'projects/hidden'), {
      name: 'Hidden',
      isActive: true,
      visibility: 'hidden',
      memberRoles: { active: 'user' }
    })
    await setDoc(doc(db, 'projects/legacy'), {
      name: 'Legacy (no visibility)',
      isActive: true,
      memberRoles: {}
    })
    await setDoc(doc(db, 'projects/closed'), {
      name: 'Closed',
      isActive: true,
      visibility: 'public',
      closedAt: new Date(),
      memberRoles: {}
    })
    await setDoc(doc(db, 'projects/deleted'), {
      name: 'Deleted',
      isActive: false,
      visibility: 'public',
      deletedAt: new Date(),
      memberRoles: {}
    })
    await setDoc(doc(db, 'projects/noRoles'), {
      name: 'No memberRoles',
      isActive: true,
      visibility: 'public'
    })
  })
})

async function seed(env: RulesTestEnvironment, fn: (db: any) => Promise<void>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await fn(ctx.firestore())
  })
}

function db(uid: string) {
  return env.authenticatedContext(uid).firestore()
}

describe('users self-update: requestedProjectId', () => {
  it('pending user may request a public open project', async () => {
    await assertSucceeds(
      updateDoc(doc(db('pending'), 'users/pending'), {
        requestedProjectId: 'pub',
        requestedAt: new Date()
      })
    )
  })

  it('pending user may not request a hidden project', async () => {
    await assertFails(
      updateDoc(doc(db('pending'), 'users/pending'), { requestedProjectId: 'hidden' })
    )
  })

  it('pending user may not request a project without visibility (legacy = hidden)', async () => {
    await assertFails(
      updateDoc(doc(db('pending'), 'users/pending'), { requestedProjectId: 'legacy' })
    )
  })

  it('pending user may not request a closed project', async () => {
    await assertFails(
      updateDoc(doc(db('pending'), 'users/pending'), { requestedProjectId: 'closed' })
    )
  })

  it('pending user may not request a deleted project', async () => {
    await assertFails(
      updateDoc(doc(db('pending'), 'users/pending'), { requestedProjectId: 'deleted' })
    )
  })

  it('pending user may not request a nonexistent project', async () => {
    await assertFails(
      updateDoc(doc(db('pending'), 'users/pending'), { requestedProjectId: 'nope' })
    )
  })

  it('pending user may clear the request with null', async () => {
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'hidden' })
    })
    await assertSucceeds(
      updateDoc(doc(db('pending'), 'users/pending'), {
        requestedProjectId: null,
        requestedAt: null
      })
    )
  })

  it('pending user may still update unrelated profile fields while holding a stale request', async () => {
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'hidden' })
    })
    await assertSucceeds(updateDoc(doc(db('pending'), 'users/pending'), { phone: '010' }))
  })

  it('pending user cannot bump assignedProjectCount together with the request', async () => {
    await assertFails(
      updateDoc(doc(db('pending'), 'users/pending'), {
        requestedProjectId: 'pub',
        assignedProjectCount: 1
      })
    )
  })

  it('pending user cannot change systemRole together with the request', async () => {
    await assertFails(
      updateDoc(doc(db('pending'), 'users/pending'), {
        requestedProjectId: 'pub',
        systemRole: 'admin'
      })
    )
  })

  it('a user cannot set requestedProjectId on someone else', async () => {
    await assertFails(updateDoc(doc(db('active'), 'users/pending'), { requestedProjectId: 'pub' }))
  })
})

describe('users self-update: onboardingCompletedAt', () => {
  it('a user may set their own onboardingCompletedAt', async () => {
    await assertSucceeds(
      updateDoc(doc(db('pending'), 'users/pending'), { onboardingCompletedAt: serverTimestamp() })
    )
  })
})

describe('users create: no join request at creation', () => {
  it('a new account may create its doc with requestedProjectId null', async () => {
    await assertSucceeds(
      setDoc(doc(db('newbie'), 'users/newbie'), {
        systemRole: 'member',
        assignedProjectCount: 0,
        requestedProjectId: null
      })
    )
  })

  it('a new account may not create its doc already requesting a hidden project', async () => {
    await assertFails(
      setDoc(doc(db('newbie'), 'users/newbie'), {
        systemRole: 'member',
        assignedProjectCount: 0,
        requestedProjectId: 'hidden'
      })
    )
  })

  it('a new account may not create its doc already requesting a public project', async () => {
    await assertFails(
      setDoc(doc(db('newbie'), 'users/newbie'), {
        systemRole: 'member',
        assignedProjectCount: 0,
        requestedProjectId: 'pub'
      })
    )
  })
})

describe('projects read: visibility', () => {
  it('pending user may list and get publicProjects', async () => {
    await seed(env, async (d) => {
      await setDoc(doc(d, 'publicProjects/pub'), { name: 'Public' })
    })
    await assertSucceeds(getDocs(collection(db('pending'), 'publicProjects')))
    await assertSucceeds(getDoc(doc(db('pending'), 'publicProjects/pub')))
  })

  it('no client may write publicProjects', async () => {
    await assertFails(setDoc(doc(db('pending'), 'publicProjects/pub'), { name: 'X' }))
    await assertFails(setDoc(doc(db('superAdmin'), 'publicProjects/pub'), { name: 'X' }))
  })

  it('pending user may not get a public project', async () => {
    await assertFails(getDoc(doc(db('pending'), 'projects/pub')))
  })

  it('pending user may not list public projects', async () => {
    await assertFails(
      getDocs(
        query(
          collection(db('pending'), 'projects'),
          where('isActive', '==', true),
          where('visibility', '==', 'public')
        )
      )
    )
  })

  it('member can still get its public project', async () => {
    await assertSucceeds(getDoc(doc(db('plainUser'), 'projects/pub')))
  })

  it('pending user may not list projects filtered only by isActive', async () => {
    await assertFails(
      getDocs(query(collection(db('pending'), 'projects'), where('isActive', '==', true)))
    )
  })

  it('active member can still get a hidden project', async () => {
    await assertSucceeds(getDoc(doc(db('active'), 'projects/hidden')))
  })

  it('active member may not get a conference they are not in', async () => {
    await assertFails(getDoc(doc(db('active'), 'projects/pub')))
  })

  it('active member lists only their own conferences, by memberRoles', async () => {
    await assertFails(
      getDocs(query(collection(db('active'), 'projects'), where('isActive', '==', true)))
    )
    const snap = await assertSucceeds(
      getDocs(
        query(
          collection(db('active'), 'projects'),
          where(new FieldPath('memberRoles', 'active'), '!=', null)
        )
      )
    )
    expect(snap.docs.map((d) => d.id)).toEqual(['hidden'])
  })

  it('system admin with no assignments can get and list every conference', async () => {
    await assertSucceeds(getDoc(doc(db('sysAdmin'), 'projects/hidden')))
    await assertSucceeds(
      getDocs(query(collection(db('sysAdmin'), 'projects'), where('isActive', '==', true)))
    )
  })
})

describe('users update: declining a join request', () => {
  const decline = (uid: string) =>
    updateDoc(doc(db(uid), 'users/pending'), {
      requestedProjectId: null,
      requestedAt: deleteField(),
      joinRequestDeclined: true
    })

  beforeEach(async () => {
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), {
        requestedProjectId: 'pub',
        requestedAt: new Date()
      })
      await setDoc(doc(d, 'projects/closedPub'), {
        name: 'Closed public',
        isActive: true,
        visibility: 'public',
        closedAt: new Date(),
        memberRoles: { projAdmin: 'admin' }
      })
    })
  })

  it('is allowed for exactly those who could approve it', async () => {
    await assertSucceeds(decline('projAdmin'))
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'pub' })
    })
    await assertSucceeds(decline('superAdmin'))
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'pub' })
    })
    await assertFails(decline('plainUser'))
    await assertFails(decline('sysAdmin'))
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'hidden' })
    })
    await assertFails(decline('projAdmin'))
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'closedPub' })
    })
    await assertFails(decline('projAdmin'))
  })

  it('leaves the decline mark to the requester only as part of a new request', async () => {
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), {
        requestedProjectId: null,
        joinRequestDeclined: true
      })
    })
    const own = doc(db('pending'), 'users/pending')
    await assertFails(updateDoc(own, { joinRequestDeclined: deleteField() }))
    await assertFails(updateDoc(own, { joinRequestDeclined: false }))
    await assertSucceeds(
      updateDoc(own, { requestedProjectId: 'pub2', joinRequestDeclined: deleteField() })
    )
  })

  it('may only clear the request', async () => {
    await assertFails(
      updateDoc(doc(db('projAdmin'), 'users/pending'), {
        requestedProjectId: null,
        joinRequestDeclined: true,
        displayName: 'x'
      })
    )
    await assertFails(
      updateDoc(doc(db('projAdmin'), 'users/pending'), { requestedProjectId: 'pub2' })
    )
  })
})

describe('projects update: adding members', () => {
  it('project admin may add a pending user who requested this project', async () => {
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'pub' })
    })
    await assertSucceeds(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), { 'memberRoles.pending': 'user' })
    )
  })

  it('project admin may not add a pending user who requested another project', async () => {
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'pub2' })
    })
    await assertFails(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), { 'memberRoles.pending': 'user' })
    )
  })

  it('project admin may not add a pending user without a request', async () => {
    await assertFails(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), { 'memberRoles.pending': 'user' })
    )
  })

  it('project admin may not add a nonexistent user', async () => {
    await assertFails(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), { 'memberRoles.ghost': 'user' })
    )
  })

  it('super_admin may add a pending user to any project', async () => {
    await assertSucceeds(
      updateDoc(doc(db('superAdmin'), 'projects/pub2'), { 'memberRoles.pending': 'user' })
    )
  })

  it('super_admin may add a member to a project with no memberRoles yet', async () => {
    await assertSucceeds(
      updateDoc(doc(db('superAdmin'), 'projects/noRoles'), { 'memberRoles.pending': 'user' })
    )
  })

  it('project admin may add an already-active user', async () => {
    await assertSucceeds(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), { 'memberRoles.active': 'user' })
    )
  })

  it('project admin may add a system admin', async () => {
    await assertSucceeds(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), { 'memberRoles.sysAdmin': 'admin' })
    )
  })

  it('project admin may not add two new keys in one update', async () => {
    await seed(env, async (d) => {
      await updateDoc(doc(d, 'users/pending'), { requestedProjectId: 'pub' })
    })
    await assertFails(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), {
        'memberRoles.pending': 'user',
        'memberRoles.active': 'user'
      })
    )
  })

  it('project admin may change an existing member role', async () => {
    await assertSucceeds(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), { 'memberRoles.plainUser': 'finance_ops' })
    )
  })

  it('project admin may remove a member', async () => {
    await assertSucceeds(
      updateDoc(doc(db('projAdmin'), 'projects/pub'), { 'memberRoles.plainUser': deleteField() })
    )
  })

  it('project admin may still update other settings', async () => {
    await assertSucceeds(updateDoc(doc(db('projAdmin'), 'projects/pub'), { name: 'Renamed' }))
  })
})

describe('projects update: visibility', () => {
  it('system admin (not a member) may update only visibility', async () => {
    await assertSucceeds(
      updateDoc(doc(db('sysAdmin'), 'projects/hidden'), { visibility: 'public' })
    )
  })

  it('system admin (not a member) may not set an invalid visibility value', async () => {
    await assertFails(updateDoc(doc(db('sysAdmin'), 'projects/hidden'), { visibility: 'secret' }))
  })

  it('system admin (not a member) may not update name', async () => {
    await assertFails(updateDoc(doc(db('sysAdmin'), 'projects/hidden'), { name: 'X' }))
  })

  it('system admin (not a member) may not update visibility together with name', async () => {
    await assertFails(
      updateDoc(doc(db('sysAdmin'), 'projects/hidden'), { visibility: 'public', name: 'X' })
    )
  })

  it('project admin may update visibility', async () => {
    await assertSucceeds(updateDoc(doc(db('projAdmin'), 'projects/pub'), { visibility: 'hidden' }))
  })

  it('project member with role user may not update visibility', async () => {
    await assertFails(updateDoc(doc(db('plainUser'), 'projects/pub'), { visibility: 'hidden' }))
  })
})
