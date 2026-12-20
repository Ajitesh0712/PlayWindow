import { Loader2, LogIn, X } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../lib/auth'

type Mode = 'signin' | 'signup' | 'confirm'

export default function AuthDialog({ onClose }: { onClose: () => void }) {
  const auth = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message || 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (mode === 'signin')
      run(async () => {
        const r = await auth.signIn(email.trim(), password)
        if (r === 'confirm') {
          setMode('confirm')
          setInfo('Please enter the verification code we emailed you.')
        } else onClose()
      })
    else if (mode === 'signup')
      run(async () => {
        const r = await auth.signUp(email.trim(), password)
        if (r === 'confirm') {
          setMode('confirm')
          setInfo(`We sent a 6-digit code to ${email.trim()}.`)
        } else {
          await auth.signIn(email.trim(), password)
          onClose()
        }
      })
    else
      run(async () => {
        await auth.confirm(email.trim(), code.trim())
        await auth.signIn(email.trim(), password)
        onClose()
      })
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-ink-950/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="card w-full max-w-md p-7 fade-up">
        <div className="flex items-start justify-between">
          <div>
            <div className="label">Amazon Cognito</div>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create an account' : 'Verify your email'}
            </h2>
            <p className="mt-1 text-sm text-ink-500">Keep your saved plans across devices. Planning works without an account too.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-ink-400 hover:bg-ink-50" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 space-y-3">
          <input className="input" type="email" required autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={mode === 'confirm'} />
          {mode !== 'confirm' && (
            <input
              className="input"
              type="password"
              required
              minLength={8}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              placeholder={mode === 'signup' ? 'Password (8+ chars, upper, lower, number)' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          {mode === 'confirm' && (
            <input className="input tracking-[0.4em]" inputMode="numeric" required placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} />
          )}
        </div>

        {info && <p className="mt-3 text-sm text-sky-700">{info}</p>}
        {error && <p className="mt-3 rounded-2xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

        <button className="btn-primary mt-5 w-full py-3" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
          {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Verify and sign in'}
        </button>

        <div className="mt-4 text-center text-sm text-ink-500">
          {mode === 'signin' && (
            <>New here? <button type="button" className="font-semibold text-sky-700" onClick={() => { setMode('signup'); setError(null) }}>Create an account</button></>
          )}
          {mode === 'signup' && (
            <>Already have an account? <button type="button" className="font-semibold text-sky-700" onClick={() => { setMode('signin'); setError(null) }}>Sign in</button></>
          )}
          {mode === 'confirm' && (
            <button type="button" className="font-semibold text-sky-700" onClick={() => run(async () => { await auth.resend(email.trim()); setInfo('A new code is on its way.') })}>
              Resend code
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
