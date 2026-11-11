import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  connectAuthEmulator
} from 'firebase/auth'
import { initializeFirestore, connectFirestoreEmulator, Timestamp } from 'firebase/firestore'
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
}

export const app = initializeApp(firebaseConfig)

export const isInAppBrowser =
  typeof navigator !== 'undefined' &&
  /KAKAOTALK|Line|FBAN|FBAV|Instagram|NAVER/i.test(navigator.userAgent)

export const auth = initializeAuth(app, {
  persistence: isInAppBrowser ? browserLocalPersistence : indexedDBLocalPersistence,
  popupRedirectResolver: browserPopupRedirectResolver
})
export const googleProvider = new GoogleAuthProvider()
// Firestore rejects `undefined` field values by default, which turns every
// `value || undefined` in a write payload into a runtime failure. Dropping
// undefined keys matches what callers already expect.
export const db = initializeFirestore(app, { ignoreUndefinedProperties: true })
export const functions = getFunctions(app)

// Connect to emulators in development
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === 'true') {
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, 'localhost', 8080)
  connectFunctionsEmulator(functions, 'localhost', 5001)
}

export const convertTimestamp = (timestamp: Timestamp | Date | undefined): Date => {
  if (!timestamp) return new Date()
  if (timestamp instanceof Timestamp) return timestamp.toDate()
  return timestamp
}

export { Timestamp }
