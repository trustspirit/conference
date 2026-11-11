/**
 * Backfill: recompute users/{uid}.assignedProjectCount from projects.memberRoles
 *
 * The security rules treat a caller as "active" (allowed to read the member
 * directory and stored files) when assignedProjectCount > 0. The counter used to
 * be maintained by increments, so it can be missing or drifted on existing users.
 * Run this before deploying the rules, otherwise a member whose counter is wrong
 * is treated like a pending sign-up.
 *
 * SAFE: Idempotent, and dry-run by default. Pass `--apply` to write.
 *
 * For emulator: pass `--emulator`.
 * For production: set GOOGLE_APPLICATION_CREDENTIALS, or use gcloud ADC.
 */

import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { countAssignedProjects } from '../functions/src/lib/assignedProjectCount'

const apply = process.argv.includes('--apply')
const useEmulator = process.argv.includes('--emulator')
if (useEmulator) {
  process.env.FIRESTORE_EMULATOR_HOST = 'localhost:8080'
}

initializeApp({ projectId: 'finance-96f46' })
const db = getFirestore()

const BATCH_LIMIT = 499

async function backfill() {
  console.log(
    `assignedProjectCount backfill — ${useEmulator ? 'emulator' : 'production'}, ` +
      `${apply ? 'APPLYING' : 'dry run (pass --apply to write)'}\n`
  )

  const [projects, users] = await Promise.all([
    db.collection('projects').select('memberRoles').get(),
    db.collection('users').select('assignedProjectCount').get()
  ])
  const allMemberRoles = projects.docs.map(
    (d) => d.data().memberRoles as Record<string, unknown> | undefined
  )

  const planned: { id: string; from: unknown; to: number }[] = []
  for (const u of users.docs) {
    const expected = countAssignedProjects(allMemberRoles, u.id)
    const current = u.data().assignedProjectCount
    if (current !== expected) planned.push({ id: u.id, from: current, to: expected })
  }

  console.log(`${users.size} user(s), ${planned.length} need a correction.`)
  for (const p of planned) console.log(`  ${p.id}: ${String(p.from)} → ${p.to}`)

  if (!apply || planned.length === 0) return

  let batch = db.batch()
  let ops = 0
  for (const { id, to } of planned) {
    batch.update(db.collection('users').doc(id), { assignedProjectCount: to })
    ops++
    if (ops >= BATCH_LIMIT) {
      await batch.commit()
      batch = db.batch()
      ops = 0
    }
  }
  if (ops > 0) await batch.commit()
  console.log(`Updated ${planned.length} document(s).`)
}

backfill()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
