import { collection, doc, getDocs, Timestamp, writeBatch, increment } from 'firebase/firestore'
import type { CSVParticipantRow } from '../../types'
import { db } from '@conference/firebase'
import { PARTICIPANTS_COLLECTION, GROUPS_COLLECTION, ROOMS_COLLECTION } from './collections'
import { createOrGetGroup } from './groups'
import { createOrGetRoom } from './rooms'

export type ImportIssueCode = 'write-failed' | 'room-full'

export interface ImportRowIssue {
  /** 1-based line number in the CSV file (the header is line 1) */
  row: number
  name: string
  code: ImportIssueCode
  detail?: string
}

export interface ImportResult {
  created: number
  updated: number
  /** Rows without a name or email */
  skipped: number
  /** Rows that could not be written at all */
  errors: ImportRowIssue[]
  /** Rows that were written, but with part of the row left out */
  warnings: ImportRowIssue[]
}

const KNOWN_FIELDS = [
  'name',
  'gender',
  'age',
  'birthDate',
  'stake',
  'ward',
  'phoneNumber',
  'email',
  'groupName',
  'roomNumber'
]

/** Same normalisation the import preview uses, so the preview and the import agree. */
export const createImportMatchKey = (name: string, gender: string, email: string): string =>
  `${name.trim().toLowerCase()}|${(gender || '').trim().toLowerCase()}|${email.trim().toLowerCase()}`

interface ExistingParticipant {
  id: string
  groupId?: string | null
  roomId?: string | null
  metadata?: Record<string, unknown> | null
}

export const importParticipantsFromCSV = async (
  rows: CSVParticipantRow[]
): Promise<ImportResult> => {
  const result: ImportResult = { created: 0, updated: 0, skipped: 0, errors: [], warnings: [] }

  const participantsRef = collection(db, PARTICIPANTS_COLLECTION)

  // One read up front instead of one query per row; also lets matching ignore case/whitespace
  const existingSnapshot = await getDocs(participantsRef)
  const existingByKey = new Map<string, ExistingParticipant>()
  existingSnapshot.forEach((docSnap) => {
    const data = docSnap.data()
    const key = createImportMatchKey(data.name || '', data.gender || '', data.email || '')
    if (!existingByKey.has(key)) {
      existingByKey.set(key, {
        id: docSnap.id,
        groupId: data.groupId,
        roomId: data.roomId,
        metadata: data.metadata
      })
    }
  })

  const groupCache = new Map<string, { id: string; name: string }>()
  // Occupancy is tracked locally because several rows may target the same room
  const roomCache = new Map<
    string,
    { id: string; roomNumber: string; occupancy: number; capacity: number }
  >()

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index]
    const rowNumber = index + 2
    const name = (row.name || '').trim()
    const email = (row.email || '').trim()

    if (!name || !email) {
      result.skipped++
      continue
    }

    try {
      const metadata: Record<string, unknown> = {}
      Object.keys(row).forEach((key) => {
        if (!KNOWN_FIELDS.includes(key) && row[key]) {
          metadata[key] = row[key]
        }
      })
      const hasMetadata = Object.keys(metadata).length > 0

      const groupName = (row.groupName || '').trim()
      let group = groupName ? groupCache.get(groupName) : undefined
      if (groupName && !group) {
        const created = await createOrGetGroup(groupName)
        group = { id: created.id, name: created.name }
        groupCache.set(groupName, group)
      }

      const roomNumber = (row.roomNumber || '').trim()
      let room = roomNumber ? roomCache.get(roomNumber) : undefined
      if (roomNumber && !room) {
        const created = await createOrGetRoom(roomNumber)
        room = {
          id: created.id,
          roomNumber: created.roomNumber,
          occupancy: created.currentOccupancy,
          capacity: created.maxCapacity
        }
        roomCache.set(roomNumber, room)
      }

      const matchKey = createImportMatchKey(name, row.gender || '', email)
      const existing = existingByKey.get(matchKey)

      const joinsGroup = !!group && group.id !== (existing?.groupId || null)
      let joinsRoom = !!room && room.id !== (existing?.roomId || null)

      if (joinsRoom && room && room.occupancy >= room.capacity) {
        // Keep the capacity invariant; the rest of the row is still imported
        joinsRoom = false
        result.warnings.push({ row: rowNumber, name, code: 'room-full', detail: room.roomNumber })
      }

      const now = Timestamp.now()
      const batch = writeBatch(db)
      const age = parseInt(row.age)

      let participantId: string
      if (!existing) {
        const newParticipantRef = doc(participantsRef)
        participantId = newParticipantRef.id
        batch.set(newParticipantRef, {
          name,
          gender: row.gender || '',
          age: age || 0,
          birthDate: row.birthDate || null,
          stake: row.stake || '',
          ward: row.ward || '',
          phoneNumber: row.phoneNumber || '',
          email,
          metadata: hasMetadata ? metadata : null,
          groupId: group?.id ?? null,
          groupName: group?.name ?? null,
          roomId: joinsRoom && room ? room.id : null,
          roomNumber: joinsRoom && room ? room.roomNumber : null,
          checkIns: [],
          createdAt: now,
          updatedAt: now
        })
      } else {
        participantId = existing.id
        // Only overwrite fields the CSV actually provides
        const update: Record<string, unknown> = { name, updatedAt: now }
        if (row.gender) update.gender = row.gender
        if (age) update.age = age
        if (row.birthDate) update.birthDate = row.birthDate
        if (row.stake) update.stake = row.stake
        if (row.ward) update.ward = row.ward
        if (row.phoneNumber) update.phoneNumber = row.phoneNumber
        if (hasMetadata) update.metadata = { ...(existing.metadata || {}), ...metadata }
        if (joinsGroup && group) {
          update.groupId = group.id
          update.groupName = group.name
        }
        if (joinsRoom && room) {
          update.roomId = room.id
          update.roomNumber = room.roomNumber
        }
        batch.update(doc(participantsRef, existing.id), update)
      }

      // Counters move in the same batch as the participant so they cannot drift
      if (joinsGroup && group) {
        if (existing?.groupId) {
          batch.update(doc(db, GROUPS_COLLECTION, existing.groupId), {
            participantCount: increment(-1),
            updatedAt: now
          })
        }
        batch.update(doc(db, GROUPS_COLLECTION, group.id), {
          participantCount: increment(1),
          updatedAt: now
        })
      }
      if (joinsRoom && room) {
        if (existing?.roomId) {
          batch.update(doc(db, ROOMS_COLLECTION, existing.roomId), {
            currentOccupancy: increment(-1),
            updatedAt: now
          })
        }
        batch.update(doc(db, ROOMS_COLLECTION, room.id), {
          currentOccupancy: increment(1),
          updatedAt: now
        })
      }

      await batch.commit()

      if (joinsRoom && room) {
        room.occupancy++
        const previousRoom = [...roomCache.values()].find((r) => r.id === existing?.roomId)
        if (previousRoom) previousRoom.occupancy--
      }

      existingByKey.set(matchKey, {
        id: participantId,
        groupId: joinsGroup && group ? group.id : existing?.groupId,
        roomId: joinsRoom && room ? room.id : existing?.roomId,
        metadata: hasMetadata ? { ...(existing?.metadata || {}), ...metadata } : existing?.metadata
      })

      if (existing) {
        result.updated++
      } else {
        result.created++
      }
    } catch (error) {
      console.error(`Import failed for CSV line ${rowNumber}:`, error)
      result.errors.push({
        row: rowNumber,
        name,
        code: 'write-failed',
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }

  return result
}
