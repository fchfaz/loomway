import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Loading } from '../../components/ui'
import { teacherClient } from '../../lib/supabase'

const AuthContext = createContext<Session | null | undefined>(undefined)
export const useSession = () => useContext(AuthContext)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    const { data } = teacherClient.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])
  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>
}

export function ProtectedRoute() {
  const session = useSession()
  const location = useLocation()
  if (session === undefined) return <Loading />
  if (!session || session.user.is_anonymous) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}
