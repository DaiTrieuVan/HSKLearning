import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import type { LoginResponse } from '../types/auth'
import { logoutUser } from '../api/auth'
import { switchModeApi } from '../api/profile'
import {
  AUTH_EXPIRED_EVENT,
  AUTH_STORAGE_KEY,
  installAuthFetchInterceptor,
  isJwtExpired,
} from '../utils/authSession'
import { clearAllMaterialCaches } from '../utils/materialCache'

// Kích hoạt interceptor sớm ngay khi module được nạp
installAuthFetchInterceptor()

interface AuthContextType {
  user: LoginResponse | null
  token: string | null
  isLoggedIn: boolean
  sessionExpiredNotice: string | null
  clearSessionExpiredNotice: () => void
  login: (data: LoginResponse) => void
  logout: () => Promise<void>
  switchMode: (mode: 'STUDENT' | 'TEACHER') => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null)

  const [session, setSession] = useState<LoginResponse | null>(() => {
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY)
      if (!stored) return null
      const parsed = JSON.parse(stored) as LoginResponse
      if (!parsed?.token || isJwtExpired(parsed.token)) {
        localStorage.removeItem(AUTH_STORAGE_KEY)
        return null
      }
      return parsed
    } catch {
      localStorage.removeItem(AUTH_STORAGE_KEY)
      return null
    }
  })

  useEffect(() => {
    installAuthFetchInterceptor()

    const handleAuthExpired = (event: Event) => {
      const customEvent = event as CustomEvent<{ message?: string }>
      clearAllMaterialCaches()
      setSession(null)
      setSessionExpiredNotice(
        customEvent.detail?.message || 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.'
      )
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired)
    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired)
    }
  }, [])

  useEffect(() => {
    if (session) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY)
    }
  }, [session])

  const clearSessionExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(null)
  }, [])

  const login = (data: LoginResponse) => {
    setSessionExpiredNotice(null)
    setSession(data)
  }

  const logout = async () => {
    clearAllMaterialCaches()
    setSessionExpiredNotice(null)
    setSession(null)
    localStorage.removeItem(AUTH_STORAGE_KEY)
    await logoutUser()
  }

  const switchMode = async (mode: 'STUDENT' | 'TEACHER') => {
    if (session && (session.roles.includes(mode) || session.roles.includes('ADMIN' as any))) {
      setSession({ ...session, activeMode: mode })
      try {
        await switchModeApi(session.token, mode)
      } catch (err) {
        console.warn('Could not persist mode to backend:', err)
      }
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user: session,
        token: session?.token || null,
        isLoggedIn: !!session,
        sessionExpiredNotice,
        clearSessionExpiredNotice,
        login,
        logout,
        switchMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
