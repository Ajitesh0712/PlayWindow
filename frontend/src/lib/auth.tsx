/**
 * Optional Amazon Cognito sign-in via AWS Amplify.
 *
 * The deployed site serves /config.json (written by deploy.sh) with the user pool
 * ids. Locally there is no config.json, so auth stays off and the app works
 * anonymously, exactly as before.
 */
import { Amplify } from 'aws-amplify'
import {
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  resendSignUpCode,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { setTokenGetter } from './api'

interface RuntimeConfig {
  cognito?: { userPoolId: string; userPoolClientId: string }
  aws?: { region?: string }
}

interface AuthState {
  enabled: boolean
  ready: boolean
  email: string | null
  signIn: (email: string, password: string) => Promise<'done' | 'confirm'>
  signUp: (email: string, password: string) => Promise<'confirm' | 'done'>
  confirm: (email: string, code: string) => Promise<void>
  resend: (email: string) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

async function loadConfig(): Promise<RuntimeConfig | null> {
  try {
    const r = await fetch('/config.json', { cache: 'no-store' })
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null
    return (await r.json()) as RuntimeConfig
  } catch {
    return null
  }
}

async function currentEmail(): Promise<string | null> {
  try {
    await getCurrentUser()
    const s = await fetchAuthSession()
    return (s.tokens?.idToken?.payload?.email as string | undefined) ?? 'Signed in'
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false)
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      const cfg = await loadConfig()
      if (cfg?.cognito?.userPoolId && cfg.cognito.userPoolClientId) {
        Amplify.configure({ Auth: { Cognito: { userPoolId: cfg.cognito.userPoolId, userPoolClientId: cfg.cognito.userPoolClientId } } })
        setTokenGetter(async () => {
          try {
            const s = await fetchAuthSession()
            return s.tokens?.idToken?.toString() ?? null
          } catch {
            return null
          }
        })
        setEnabled(true)
        setEmail(await currentEmail())
      }
      setReady(true)
    })()
  }, [])

  const doSignIn = useCallback(async (u: string, p: string) => {
    const r = await signIn({ username: u, password: p })
    if (r.nextStep.signInStep === 'CONFIRM_SIGN_UP') return 'confirm' as const
    if (!r.isSignedIn) throw new Error('Additional sign-in steps are not supported yet.')
    setEmail(await currentEmail())
    return 'done' as const
  }, [])

  const doSignUp = useCallback(async (u: string, p: string) => {
    const r = await signUp({ username: u, password: p, options: { userAttributes: { email: u } } })
    return r.nextStep.signUpStep === 'CONFIRM_SIGN_UP' ? ('confirm' as const) : ('done' as const)
  }, [])

  const value: AuthState = {
    enabled,
    ready,
    email,
    signIn: doSignIn,
    signUp: doSignUp,
    confirm: async (u, code) => {
      await confirmSignUp({ username: u, confirmationCode: code })
    },
    resend: async (u) => {
      await resendSignUpCode({ username: u })
    },
    signOut: async () => {
      await signOut()
      setEmail(null)
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth must be used inside AuthProvider')
  return v
}
