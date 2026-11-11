import { atom } from 'jotai'
import type { Participant, Group, Room } from '../types'
import {
  getAllParticipants,
  getAllGroups,
  getAllRooms,
  subscribeToParticipants,
  subscribeToGroups,
  subscribeToRooms,
  isFirebaseConfigured
} from '../services/firebase'
import { addToastAtom } from './toastStore'
import { getErrorMessage } from '../utils/errorMessage'
import i18n from '../i18n'

export const participantsAtom = atom<Participant[]>([])
export const groupsAtom = atom<Group[]>([])
export const roomsAtom = atom<Room[]>([])
export const isLoadingAtom = atom(true)
export const isSyncingAtom = atom(false)
export const lastSyncTimeAtom = atom<Date | null>(null)

const unsubscribesAtom = atom<Array<() => void>>([])

let hasShownConnectionToast = false

export const syncAtom = atom(null, async (get, set, showToast: boolean = false) => {
  if (!isFirebaseConfigured()) {
    set(addToastAtom, { message: 'Firebase not configured', type: 'warning' })
    return
  }

  set(isSyncingAtom, true)
  const minDelay = new Promise((resolve) => setTimeout(resolve, 500))

  try {
    const [participantsData, groupsData, roomsData] = await Promise.all([
      getAllParticipants(),
      getAllGroups(),
      getAllRooms(),
      minDelay
    ])
    set(participantsAtom, participantsData)
    set(groupsAtom, groupsData)
    set(roomsAtom, roomsData)
    set(lastSyncTimeAtom, new Date())
    if (showToast) {
      set(addToastAtom, { message: 'Data synced successfully', type: 'success' })
    }
  } catch (error) {
    console.error('Sync error:', error)
    set(addToastAtom, {
      message: getErrorMessage(error, 'Sync failed'),
      type: 'error'
    })
  } finally {
    set(isSyncingAtom, false)
    set(isLoadingAtom, false)
  }
})

export const setupRealtimeListenersAtom = atom(null, (get, set) => {
  if (!isFirebaseConfigured()) return

  const existingUnsubs = get(unsubscribesAtom)
  if (existingUnsubs.length > 0) return

  try {
    // Firestore ends a listener after an error, so the screen would otherwise keep showing
    // stale data (or a skeleton forever) without any hint.
    let hasReportedError = false
    const handleListenerError = (error: Error) => {
      console.error('Realtime listener error:', error)
      set(isLoadingAtom, false)
      if (hasReportedError) return
      hasReportedError = true
      set(addToastAtom, {
        message: getErrorMessage(error, i18n.t('toast.realtimeDisconnected')),
        type: 'error',
        duration: 8000
      })
    }

    // Detail pages look up groups and rooms too, so loading ends once all three have arrived
    const pending = new Set(['participants', 'groups', 'rooms'])
    const markLoaded = (name: string) => {
      pending.delete(name)
      if (pending.size === 0) set(isLoadingAtom, false)
    }

    const unsubParticipants = subscribeToParticipants((data) => {
      set(participantsAtom, data)
      set(lastSyncTimeAtom, new Date())
      markLoaded('participants')
    }, handleListenerError)

    const unsubGroups = subscribeToGroups((data) => {
      set(groupsAtom, data)
      markLoaded('groups')
    }, handleListenerError)

    const unsubRooms = subscribeToRooms((data) => {
      set(roomsAtom, data)
      markLoaded('rooms')
    }, handleListenerError)

    set(unsubscribesAtom, [unsubParticipants, unsubGroups, unsubRooms])

    if (!hasShownConnectionToast) {
      hasShownConnectionToast = true
      set(addToastAtom, { message: 'Connected to database', type: 'info', duration: 2000 })
    }
  } catch (error) {
    console.error('Error setting up realtime listeners:', error)
    set(syncAtom)
  }
})

export const cleanupListenersAtom = atom(null, (get, set) => {
  const unsubscribes = get(unsubscribesAtom)
  unsubscribes.forEach((unsub) => unsub())
  set(unsubscribesAtom, [])
})
