export { app, db, convertTimestamp, Timestamp } from '@conference/firebase'
export { auth, signInWithGoogle, signOut, onAuthChange } from '@conference/firebase'
export type { User } from '@conference/firebase'

// App-specific collection names
export {
  PARTICIPANTS_COLLECTION,
  GROUPS_COLLECTION,
  ROOMS_COLLECTION,
  USERS_COLLECTION,
  SCHEDULES_COLLECTION
} from './collections'

// Backward-compatible helpers
import { db } from '@conference/firebase'
export const getDb = () => db
export const isFirebaseConfigured = (): boolean => {
  return !!import.meta.env.VITE_FIREBASE_PROJECT_ID
}

// Participant Services
export {
  getParticipantById,
  getAllParticipants,
  addParticipant,
  updateParticipant,
  checkInParticipant,
  checkOutParticipant,
  moveParticipantsToRoom,
  moveParticipantsToGroup,
  removeParticipantFromGroup,
  removeParticipantFromRoom,
  CheckInStateError
} from './participants'
export type {
  CreateParticipantData,
  UpdateParticipantData,
  CheckInStateErrorCode
} from './participants'

// Group Services
export {
  getAllGroups,
  getGroupById,
  createOrGetGroup,
  assignParticipantToGroup,
  updateGroup,
  deleteGroup,
  getGroupsPaginated
} from './groups'
export type { CreateGroupOptions, UpdateGroupData } from './groups'

// Room Services
export {
  getAllRooms,
  getRoomById,
  createOrGetRoom,
  assignParticipantToRoom,
  updateRoom,
  deleteRoom,
  getRoomsPaginated
} from './rooms'
export type { CreateRoomOptions, UpdateRoomData } from './rooms'

// Real-time Subscriptions
export { subscribeToParticipants, subscribeToGroups, subscribeToRooms } from './subscriptions'
export type { DataListener, ErrorListener } from './subscriptions'

// CSV Import
export { importParticipantsFromCSV, createImportMatchKey } from './csvImport'
export type { ImportResult, ImportRowIssue, ImportIssueCode } from './csvImport'

// Data Reset
export { resetAllData } from './dataReset'
export type { ResetResult } from './dataReset'

// Users
export { getUsers, setUserRole, removeUserRole } from './users'
export type { AppUser, UserRole } from './users'

// Bus Routes
export {
  getAllBusRoutes,
  getBusRouteById,
  createOrGetBusRoute,
  updateBusRoute,
  deleteBusRoute,
  assignParticipantToBus,
  removeParticipantFromBus,
  getAllRegions,
  moveParticipantsToBus,
  markBusAsArrived,
  cancelBusArrival,
  getBusesPaginated,
  subscribeToBuses,
  BUSES_COLLECTION
} from './buses'
export type { CreateBusRouteOptions, UpdateBusRouteData } from './buses'

// Schedule Services
export {
  getAllSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  subscribeToSchedules
} from './schedules'
export type { CreateScheduleData, UpdateScheduleData } from './schedules'
