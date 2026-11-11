import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth'
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'
import { auth, googleProvider, db } from '@conference/firebase'
import { AppUser } from '../types'
import { INVENTORY_USERS_COLLECTION } from '../collections'

interface AuthContextType {
  user: User | null
  appUser: AppUser | null
  loading: boolean
  needsConsent: boolean
  accessDenied: boolean
  signInWithGoogle: () => Promise<void>
  logout: () => Promise<void>
  updateAppUser: (fields: Pick<AppUser, 'consentAgreedAt'>) => Promise<void>
  setNeedsConsent: (v: boolean) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [appUser, setAppUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [needsConsent, setNeedsConsent] = useState(false)
  const [accessDenied, setAccessDenied] = useState(false)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        setUser(firebaseUser)
        setAccessDenied(false)
        if (firebaseUser) {
          const userDoc = await getDoc(doc(db, INVENTORY_USERS_COLLECTION, firebaseUser.uid))
          if (userDoc.exists()) {
            const data = userDoc.data() as AppUser
            setAppUser(data)
            setNeedsConsent(!data.consentAgreedAt)
          } else {
            const newUser: AppUser = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              name: firebaseUser.displayName || '',
              role: 'viewer',
              projectIds: []
            }
            await setDoc(doc(db, INVENTORY_USERS_COLLECTION, firebaseUser.uid), newUser)
            setAppUser(newUser)
            setNeedsConsent(true)
          }
        } else {
          setAppUser(null)
          setNeedsConsent(false)
        }
      } catch (error) {
        console.error('Auth state error:', error)
        setAppUser(null)
        setNeedsConsent(false)
        setAccessDenied(!!firebaseUser)
      } finally {
        setLoading(false)
      }
    })
    return unsubscribe
  }, [])

  const handleSignIn = async () => {
    await signInWithPopup(auth, googleProvider)
  }

  const logout = async () => {
    await signOut(auth)
  }

  const updateAppUser = async (fields: Pick<AppUser, 'consentAgreedAt'>) => {
    if (!user) return
    const updateData: Record<string, unknown> = {}
    if ('consentAgreedAt' in fields) {
      updateData.consentAgreedAt = fields.consentAgreedAt
    }
    await updateDoc(doc(db, INVENTORY_USERS_COLLECTION, user.uid), updateData)
    setAppUser((prev) => (prev ? { ...prev, ...fields } : prev))
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        appUser,
        loading,
        needsConsent,
        accessDenied,
        signInWithGoogle: handleSignIn,
        logout,
        updateAppUser,
        setNeedsConsent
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
