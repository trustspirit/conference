import { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react'
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  getRedirectResult,
  User
} from 'firebase/auth'
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore'
import { auth, googleProvider, db } from '@conference/firebase'
import { useToast } from 'trust-ui-react'
import i18n from '../lib/i18n'
import { AppUser } from '../types'
import { COLLECTIONS } from '../../functions/src/shared/collections'

interface AuthContextType {
  user: User | null
  appUser: AppUser | null
  loading: boolean
  userDocError: boolean
  retryUserDoc: () => void
  signInWithGoogle: () => Promise<void>
  logout: () => Promise<void>
  updateAppUser: (fields: Partial<AppUser>) => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

// Installed-PWA contexts can't reliably host an OAuth popup window.
function isStandaloneDisplay(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  )
}

// Popup failures that indicate the environment (not the user) rejected the
// popup, so a redirect flow is worth attempting instead.
const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/operation-not-supported-in-this-environment',
  'auth/web-storage-unsupported'
])

export function AuthProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast
  const [user, setUser] = useState<User | null>(null)
  const [appUser, setAppUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [userDocError, setUserDocError] = useState(false)
  const [userDocAttempt, setUserDocAttempt] = useState(0)

  useEffect(() => {
    getRedirectResult(auth).catch(() => {
      // Redirect result already consumed or no redirect happened
    })
  }, [])

  useEffect(() => {
    let unsubscribeUserDoc: (() => void) | null = null
    // Guards against a sign-out landing while a previous callback is still awaiting Firestore.
    let generation = 0

    const subscribeUserDoc = (uid: string) => {
      unsubscribeUserDoc = onSnapshot(
        doc(db, COLLECTIONS.users, uid),
        (snap) => {
          if (!snap.exists()) return
          // Estimate pending server timestamps: with the default they read as null until
          // the write is acknowledged, which would make onboardingCompletedAt look unset.
          const next = snap.data({ serverTimestamps: 'estimate' }) as AppUser
          setAppUser(next)
        },
        (err) => console.error('User doc subscription error:', err)
      )
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const myGeneration = ++generation
      if (unsubscribeUserDoc) {
        unsubscribeUserDoc()
        unsubscribeUserDoc = null
      }
      setUserDocError(false)
      try {
        setUser(firebaseUser)
        if (firebaseUser) {
          const userDoc = await getDoc(doc(db, COLLECTIONS.users, firebaseUser.uid))
          if (myGeneration !== generation) return
          if (userDoc.exists()) {
            const data = userDoc.data() as AppUser
            setAppUser(data)
            subscribeUserDoc(firebaseUser.uid)
          } else {
            const newUser: AppUser = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              name: firebaseUser.displayName || '',
              displayName: '',
              phone: '',
              bankName: '',
              bankAccount: '',
              defaultCommittee: 'operations',
              signature: '',
              bankBookImage: '',
              bankBookPath: '',
              bankBookUrl: '',
              systemRole: 'member',
              assignedProjectCount: 0
            }
            await setDoc(doc(db, COLLECTIONS.users, firebaseUser.uid), newUser)
            if (myGeneration !== generation) return
            setAppUser(newUser)
            subscribeUserDoc(firebaseUser.uid)
          }
        } else {
          setAppUser(null)
        }
      } catch (error) {
        if (myGeneration !== generation) return
        console.error('Auth state error:', error)
        setAppUser(null)
        setUserDocError(firebaseUser !== null)
      } finally {
        if (myGeneration === generation) setLoading(false)
      }
    })
    return () => {
      generation++
      unsubscribe()
      if (unsubscribeUserDoc) unsubscribeUserDoc()
    }
  }, [userDocAttempt])

  const signInWithGoogle = async () => {
    if (isStandaloneDisplay()) {
      try {
        await signInWithRedirect(auth, googleProvider)
        return
      } catch (error: unknown) {
        console.error('Google sign-in redirect error:', error)
        const firebaseError = error as { code?: string; message?: string }
        toastRef.current({
          variant: 'danger',
          message: `${i18n.t('auth.loginFailed')}: ${firebaseError.code || firebaseError.message}`
        })
        return
      }
    }
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (error: unknown) {
      console.error('Google sign-in error:', error)
      const firebaseError = error as { code?: string; message?: string }
      if (firebaseError.code && POPUP_FALLBACK_CODES.has(firebaseError.code)) {
        try {
          await signInWithRedirect(auth, googleProvider)
          return
        } catch {
          // redirect also failed
        }
      }
      toastRef.current({
        variant: 'danger',
        message: `${i18n.t('auth.loginFailed')}: ${firebaseError.code || firebaseError.message}`
      })
    }
  }

  const logout = async () => {
    await signOut(auth)
  }

  const updateAppUser = async (fields: Partial<AppUser>) => {
    if (!user) return
    const updateData: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) updateData[key] = value
    }
    await updateDoc(doc(db, COLLECTIONS.users, user.uid), updateData)
    setAppUser((prev) => {
      if (!prev) return prev
      const filtered = { ...prev }
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined) (filtered as Record<string, unknown>)[key] = value
      }
      return filtered as AppUser
    })
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        appUser,
        loading,
        userDocError,
        retryUserDoc: () => setUserDocAttempt((n) => n + 1),
        signInWithGoogle,
        logout,
        updateAppUser
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
