import { collection, doc, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore'
import { db } from './firebase'
import type { User } from './firebase'

const ADMINS_COLLECTION = 'registration_admins'

export interface AdminEntry {
  email: string
  addedAt: Date
}

export class LastAdminError extends Error {
  constructor() {
    super('At least one admin is required')
    this.name = 'LastAdminError'
  }
}

export const getAdmins = async (): Promise<AdminEntry[]> => {
  const snapshot = await getDocs(collection(db, ADMINS_COLLECTION))
  return snapshot.docs.map((d) => ({
    email: d.id,
    addedAt: d.data().addedAt?.toDate?.() || new Date()
  }))
}

/**
 * Mirrors isRegistrationAdmin() in the Firestore/Storage rules: listed in
 * registration_admins by email, or an admin of the check-in app.
 * Only reads the caller's own documents, so it works for non-admins too.
 */
export const isAdmin = async (user: User): Promise<boolean> => {
  // Checked independently: a denied read on one path must not hide the other.
  const [listed, checkinAdmin] = await Promise.all([
    user.email
      ? getDoc(doc(db, ADMINS_COLLECTION, user.email.toLowerCase()))
          .then((snap) => snap.exists())
          .catch(() => false)
      : false,
    getDoc(doc(db, 'users', user.uid))
      .then((snap) => snap.data()?.role === 'admin')
      .catch(() => false)
  ])
  return listed || checkinAdmin
}

export const addAdmin = async (email: string): Promise<void> => {
  const normalized = email.toLowerCase().trim()
  await setDoc(doc(db, ADMINS_COLLECTION, normalized), {
    addedAt: new Date()
  })
}

export const removeAdmin = async (email: string): Promise<void> => {
  const admins = await getAdmins()
  if (admins.length <= 1) {
    throw new LastAdminError()
  }
  await deleteDoc(doc(db, ADMINS_COLLECTION, email.toLowerCase().trim()))
}
