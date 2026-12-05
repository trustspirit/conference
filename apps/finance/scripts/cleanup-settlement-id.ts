/**
 * Delete the legacy requests.settlementId field (settlements.requestIds is the link).
 * Idempotent, dry-run by default: `--apply` to write, `--emulator` for the emulator.
 * Production: set GOOGLE_APPLICATION_CREDENTIALS, or use gcloud ADC.
 */

import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const apply = process.argv.includes('--apply')
const useEmulator = process.argv.includes('--emulator')
if (useEmulator) process.env.FIRESTORE_EMULATOR_HOST = 'localhost:8080'

initializeApp({ projectId: 'finance-96f46' })
const db = getFirestore()

async function cleanup() {
  const snap = await db.collection('requests').get()
  const stale = snap.docs.filter((d) => 'settlementId' in d.data())
  console.log(
    `${stale.length} request(s) with settlementId — ${useEmulator ? 'emulator' : 'production'}, ` +
      `${apply ? 'APPLYING' : 'dry run (pass --apply to write)'}`
  )
  if (!apply) return

  const writer = db.bulkWriter()
  for (const d of stale) writer.update(d.ref, { settlementId: FieldValue.delete() })
  await writer.close()
  console.log(`Removed settlementId from ${stale.length} request(s).`)
}

cleanup()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
