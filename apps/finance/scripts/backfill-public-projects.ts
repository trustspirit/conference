/**
 * Backfill: write publicProjects/{id} (the signup picker's projection) for every
 * project, and delete projections whose project is no longer requestable.
 * The onProjectPublicWrite trigger keeps it in sync afterwards.
 *
 * SAFE: Idempotent, and dry-run by default. Pass `--apply` to write.
 *
 * For emulator: pass `--emulator`.
 * For production: set GOOGLE_APPLICATION_CREDENTIALS, or use gcloud ADC.
 */

import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
// functions/ is CommonJS; Node's ESM loader exposes it only as a default export.
import publicProject from '../functions/src/lib/publicProject'

const apply = process.argv.includes('--apply')
const useEmulator = process.argv.includes('--emulator')
if (useEmulator) {
  process.env.FIRESTORE_EMULATOR_HOST = 'localhost:8080'
}

initializeApp({ projectId: 'finance-96f46' })
const db = getFirestore()
const { publicProjectOf, syncPublicProject } = publicProject

async function backfill() {
  console.log(
    `publicProjects backfill — ${useEmulator ? 'emulator' : 'production'}, ` +
      `${apply ? 'APPLYING' : 'dry run (pass --apply to write)'}\n`
  )

  const [projects, existing] = await Promise.all([
    db.collection('projects').get(),
    db.collection('publicProjects').get()
  ])
  const projectIds = new Set(projects.docs.map((d) => d.id))
  const orphans = existing.docs.filter((d) => !projectIds.has(d.id)).map((d) => d.id)

  for (const p of projects.docs) {
    const projection = publicProjectOf(p.data())
    console.log(`  ${p.id}: ${projection ? `public (${projection.name})` : 'none'}`)
  }
  for (const id of orphans) console.log(`  ${id}: orphan, delete`)

  if (!apply) return

  for (const p of projects.docs) await syncPublicProject(db, p.id, p.data())
  for (const id of orphans) await syncPublicProject(db, id, undefined)
  console.log(`Synced ${projects.size} project(s), removed ${orphans.length} orphan(s).`)
}

backfill()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
