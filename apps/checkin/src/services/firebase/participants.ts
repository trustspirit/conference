import {
  collection,
  doc,
  getDocs,
  getDoc,
  updateDoc,
  query,
  where,
  orderBy,
  Timestamp,
  writeBatch,
  runTransaction,
  increment,
  limit
} from 'firebase/firestore'
import type { Participant, CheckInRecord } from '../../types'
import { db, convertTimestamp } from '@conference/firebase'
import { PARTICIPANTS_COLLECTION, GROUPS_COLLECTION, ROOMS_COLLECTION } from './collections'

export type CheckInStateErrorCode = 'already-checked-in' | 'already-checked-out'

/** Thrown when a check-in/out is rejected because another device got there first. */
export class CheckInStateError extends Error {
  readonly reason: CheckInStateErrorCode

  constructor(reason: CheckInStateErrorCode) {
    super(reason)
    this.name = 'CheckInStateError'
    this.reason = reason
  }
}

type StoredCheckIn = { id: string; checkInTime: Timestamp; checkOutTime?: Timestamp }

export const getParticipantById = async (id: string): Promise<Participant | null> => {
  const docRef = doc(db, PARTICIPANTS_COLLECTION, id)
  const docSnap = await getDoc(docRef)

  if (!docSnap.exists()) return null

  const data = docSnap.data()
  return {
    id: docSnap.id,
    ...data,
    isPaid: data.isPaid ?? false,
    memo: data.memo || '',
    checkIns: (data.checkIns || []).map(
      (ci: { id: string; checkInTime: Timestamp; checkOutTime?: Timestamp }) => ({
        ...ci,
        checkInTime: convertTimestamp(ci.checkInTime),
        checkOutTime: ci.checkOutTime ? convertTimestamp(ci.checkOutTime) : undefined
      })
    ),
    createdAt: convertTimestamp(data.createdAt),
    updatedAt: convertTimestamp(data.updatedAt)
  } as Participant
}

export const getAllParticipants = async (): Promise<Participant[]> => {
  const participantsRef = collection(db, PARTICIPANTS_COLLECTION)
  const q = query(participantsRef, orderBy('name'))
  const snapshot = await getDocs(q)

  return snapshot.docs.map((docSnap) => {
    const data = docSnap.data()
    return {
      id: docSnap.id,
      ...data,
      isPaid: data.isPaid ?? false,
      memo: data.memo || '',
      checkIns: (data.checkIns || []).map(
        (ci: { id: string; checkInTime: Timestamp; checkOutTime?: Timestamp }) => ({
          ...ci,
          checkInTime: convertTimestamp(ci.checkInTime),
          checkOutTime: ci.checkOutTime ? convertTimestamp(ci.checkOutTime) : undefined
        })
      ),
      createdAt: convertTimestamp(data.createdAt),
      updatedAt: convertTimestamp(data.updatedAt)
    } as Participant
  })
}

export interface CreateParticipantData {
  name: string
  email: string
  gender?: string
  age?: number
  birthDate?: string
  stake?: string
  ward?: string
  phoneNumber?: string
  isPaid?: boolean
  memo?: string
  groupId?: string
  groupName?: string
  roomId?: string
  roomNumber?: string
}

export interface UpdateParticipantData {
  name?: string
  email?: string
  gender?: string
  age?: number
  birthDate?: string
  stake?: string
  ward?: string
  phoneNumber?: string
  isPaid?: boolean
  memo?: string
}

export const addParticipant = async (data: CreateParticipantData): Promise<Participant> => {
  const participantsRef = collection(db, PARTICIPANTS_COLLECTION)

  // Check if email already exists
  const q = query(participantsRef, where('email', '==', data.email), limit(1))
  const snapshot = await getDocs(q)

  if (!snapshot.empty) {
    throw new Error('A participant with this email already exists')
  }

  const now = Timestamp.now()
  const newParticipantRef = doc(participantsRef)

  const participantData = {
    name: data.name,
    email: data.email,
    gender: data.gender || '',
    age: data.age || 0,
    birthDate: data.birthDate || null,
    stake: data.stake || '',
    ward: data.ward || '',
    phoneNumber: data.phoneNumber || '',
    isPaid: data.isPaid ?? false,
    memo: data.memo || '',
    groupId: data.groupId || null,
    groupName: data.groupName || null,
    roomId: data.roomId || null,
    roomNumber: data.roomNumber || null,
    checkIns: [],
    createdAt: now,
    updatedAt: now
  }

  // One batch so the participant and the group/room counters cannot diverge
  const batch = writeBatch(db)
  batch.set(newParticipantRef, participantData)

  if (data.groupId) {
    batch.update(doc(db, GROUPS_COLLECTION, data.groupId), {
      participantCount: increment(1),
      updatedAt: now
    })
  }

  if (data.roomId) {
    batch.update(doc(db, ROOMS_COLLECTION, data.roomId), {
      currentOccupancy: increment(1),
      updatedAt: now
    })
  }

  await batch.commit()

  return {
    id: newParticipantRef.id,
    ...participantData,
    birthDate: data.birthDate || undefined,
    groupId: data.groupId,
    groupName: data.groupName,
    roomId: data.roomId,
    roomNumber: data.roomNumber,
    checkIns: [],
    createdAt: now.toDate(),
    updatedAt: now.toDate()
  }
}

export const updateParticipant = async (
  participantId: string,
  data: UpdateParticipantData
): Promise<Participant> => {
  const docRef = doc(db, PARTICIPANTS_COLLECTION, participantId)
  const docSnap = await getDoc(docRef)

  if (!docSnap.exists()) throw new Error('Participant not found')

  const currentData = docSnap.data()

  if (data.email && data.email !== currentData.email) {
    const emailQuery = query(
      collection(db, PARTICIPANTS_COLLECTION),
      where('email', '==', data.email),
      limit(1)
    )
    const emailSnapshot = await getDocs(emailQuery)
    if (!emailSnapshot.empty) {
      throw new Error('Email already exists')
    }
  }

  const updateData: Record<string, unknown> = {
    updatedAt: Timestamp.now()
  }

  if (data.name !== undefined) updateData.name = data.name
  if (data.email !== undefined) updateData.email = data.email
  if (data.gender !== undefined) updateData.gender = data.gender
  if (data.age !== undefined) updateData.age = data.age
  if (data.birthDate !== undefined) updateData.birthDate = data.birthDate
  if (data.stake !== undefined) updateData.stake = data.stake
  if (data.ward !== undefined) updateData.ward = data.ward
  if (data.phoneNumber !== undefined) updateData.phoneNumber = data.phoneNumber
  if (data.isPaid !== undefined) updateData.isPaid = data.isPaid
  if (data.memo !== undefined) updateData.memo = data.memo

  await updateDoc(docRef, updateData)

  const updatedSnap = await getDoc(docRef)
  const updatedData = updatedSnap.data()!

  return {
    id: updatedSnap.id,
    ...updatedData,
    checkIns: (updatedData.checkIns || []).map(
      (ci: { id: string; checkInTime: Timestamp; checkOutTime?: Timestamp }) => ({
        id: ci.id,
        checkInTime: ci.checkInTime.toDate(),
        checkOutTime: ci.checkOutTime?.toDate()
      })
    ),
    createdAt: convertTimestamp(updatedData.createdAt),
    updatedAt: convertTimestamp(updatedData.updatedAt)
  } as Participant
}

export const checkInParticipant = async (participantId: string): Promise<CheckInRecord> => {
  const docRef = doc(db, PARTICIPANTS_COLLECTION, participantId)

  // Transaction: two desks scanning the same person must not both append an open record
  return runTransaction(db, async (tx) => {
    const docSnap = await tx.get(docRef)
    if (!docSnap.exists()) throw new Error('Participant not found')

    const checkIns: StoredCheckIn[] = docSnap.data().checkIns || []
    if (checkIns.some((ci) => !ci.checkOutTime)) {
      throw new CheckInStateError('already-checked-in')
    }

    const newCheckIn: CheckInRecord = {
      id: crypto.randomUUID(),
      checkInTime: new Date()
    }

    tx.update(docRef, {
      checkIns: [
        ...checkIns,
        { id: newCheckIn.id, checkInTime: Timestamp.fromDate(newCheckIn.checkInTime) }
      ],
      updatedAt: Timestamp.now()
    })

    return newCheckIn
  })
}

export const checkOutParticipant = async (
  participantId: string,
  checkInId: string
): Promise<void> => {
  const docRef = doc(db, PARTICIPANTS_COLLECTION, participantId)

  await runTransaction(db, async (tx) => {
    const docSnap = await tx.get(docRef)
    if (!docSnap.exists()) throw new Error('Participant not found')

    const checkIns: StoredCheckIn[] = docSnap.data().checkIns || []
    const target = checkIns.find((ci) => ci.id === checkInId)
    if (!target || target.checkOutTime) {
      throw new CheckInStateError('already-checked-out')
    }

    const now = Timestamp.now()
    tx.update(docRef, {
      checkIns: checkIns.map((ci) => (ci.id === checkInId ? { ...ci, checkOutTime: now } : ci)),
      updatedAt: now
    })
  })
}

export const moveParticipantsToRoom = async (
  participantIds: string[],
  targetRoomId: string,
  targetRoomNumber: string
): Promise<void> => {
  if (participantIds.length === 0) return

  const roomRef = doc(db, ROOMS_COLLECTION, targetRoomId)

  // Transaction: the capacity check and the occupancy change must see the same room state
  await runTransaction(db, async (tx) => {
    const roomSnap = await tx.get(roomRef)
    if (!roomSnap.exists()) throw new Error('Target room not found')

    const roomData = roomSnap.data()
    const availableSpace = roomData.maxCapacity - roomData.currentOccupancy

    const participantSnaps = await Promise.all(
      participantIds.map((id) => tx.get(doc(db, PARTICIPANTS_COLLECTION, id)))
    )

    const moving = participantSnaps.filter(
      (snap) => snap.exists() && snap.data().roomId !== targetRoomId
    )

    if (moving.length > availableSpace) {
      throw new Error(
        `Room capacity exceeded. Available: ${availableSpace}, Trying to move: ${moving.length}`
      )
    }
    if (moving.length === 0) return

    const now = Timestamp.now()
    const oldRoomChanges: Record<string, number> = {}

    for (const snap of moving) {
      const oldRoomId = snap.data()?.roomId
      tx.update(snap.ref, {
        roomId: targetRoomId,
        roomNumber: targetRoomNumber,
        updatedAt: now
      })
      if (oldRoomId) {
        oldRoomChanges[oldRoomId] = (oldRoomChanges[oldRoomId] || 0) - 1
      }
    }

    for (const [roomId, change] of Object.entries(oldRoomChanges)) {
      tx.update(doc(db, ROOMS_COLLECTION, roomId), {
        currentOccupancy: increment(change),
        updatedAt: now
      })
    }

    tx.update(roomRef, {
      currentOccupancy: increment(moving.length),
      updatedAt: now
    })
  })
}

export const moveParticipantsToGroup = async (
  participantIds: string[],
  targetGroupId: string,
  targetGroupName: string
): Promise<void> => {
  if (participantIds.length === 0) return

  const groupRef = doc(db, GROUPS_COLLECTION, targetGroupId)
  const groupSnap = await getDoc(groupRef)

  if (!groupSnap.exists()) throw new Error('Target group not found')

  const participantRefs = await Promise.all(
    participantIds.map(async (id) => {
      const ref = doc(db, PARTICIPANTS_COLLECTION, id)
      const snap = await getDoc(ref)
      return { ref, snap, id }
    })
  )

  const validParticipants = participantRefs.filter((p) => p.snap.exists())

  const batch = writeBatch(db)
  const groupCountChanges: Record<string, number> = {}

  for (const { ref, snap } of validParticipants) {
    const data = snap.data()!
    const oldGroupId = data.groupId

    if (oldGroupId === targetGroupId) continue

    batch.update(ref, {
      groupId: targetGroupId,
      groupName: targetGroupName,
      updatedAt: Timestamp.now()
    })

    if (oldGroupId) {
      groupCountChanges[oldGroupId] = (groupCountChanges[oldGroupId] || 0) - 1
    }
    groupCountChanges[targetGroupId] = (groupCountChanges[targetGroupId] || 0) + 1
  }

  for (const [groupId, change] of Object.entries(groupCountChanges)) {
    const ref = doc(db, GROUPS_COLLECTION, groupId)
    batch.update(ref, {
      participantCount: increment(change),
      updatedAt: Timestamp.now()
    })
  }

  await batch.commit()
}

export const removeParticipantFromGroup = async (participantId: string): Promise<void> => {
  const participantRef = doc(db, PARTICIPANTS_COLLECTION, participantId)
  const participantSnap = await getDoc(participantRef)

  if (!participantSnap.exists()) throw new Error('Participant not found')

  const data = participantSnap.data()
  const groupId = data.groupId

  if (!groupId) return

  const batch = writeBatch(db)

  batch.update(participantRef, {
    groupId: null,
    groupName: null,
    updatedAt: Timestamp.now()
  })

  const groupRef = doc(db, GROUPS_COLLECTION, groupId)
  batch.update(groupRef, {
    participantCount: increment(-1),
    updatedAt: Timestamp.now()
  })

  await batch.commit()
}

export const removeParticipantFromRoom = async (participantId: string): Promise<void> => {
  const participantRef = doc(db, PARTICIPANTS_COLLECTION, participantId)
  const participantSnap = await getDoc(participantRef)

  if (!participantSnap.exists()) throw new Error('Participant not found')

  const data = participantSnap.data()
  const roomId = data.roomId

  if (!roomId) return

  const batch = writeBatch(db)

  batch.update(participantRef, {
    roomId: null,
    roomNumber: null,
    updatedAt: Timestamp.now()
  })

  const roomRef = doc(db, ROOMS_COLLECTION, roomId)
  batch.update(roomRef, {
    currentOccupancy: increment(-1),
    updatedAt: Timestamp.now()
  })

  await batch.commit()
}
