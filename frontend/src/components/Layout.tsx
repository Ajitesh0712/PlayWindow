import { CalendarCheck, Cloud, Compass, LayoutDashboard, LogIn, LogOut, Menu, Sparkles, UserRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { api } from '../lib/api'
import type { Health } from '../lib/api'
import { useAuth } from '../lib/auth'
import AuthDialog from './AuthDialog'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/plan', label: 'Plan', icon: Sparkles },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/plans', label: 'My Plans', icon: CalendarCheck },
]

export function Logo({ className = '' }: { className?: string }) {
  return (
    <Link to="/" className={`flex items-center gap-2.5 ${className}`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 shadow-md shadow-emerald-500/25">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="white" strokeWidth="2.4">
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M12 4v16M4 12h16" />
        </svg>
      </span>
      <span className="text-lg font-extrabold tracking-tight text-ink-900">PlayWindow</span>
    </Link>
  )
}

function AccountButton({ onSignIn }: { onSignIn: () => void }) {
  const auth = useAuth()
  const [menu, setMenu] = useState(false)
  if (!auth.enabled || !auth.ready) return null
  if (!auth.email)
    return (
      <button className="btn-ghost" onClick={onSignIn}>
        <LogIn className="h-4 w-4" /> Sign in
      </button>
    )
  return (
    <div className="relative">
      <button className="btn-ghost max-w-56" onClick={() => setMenu((m) => !m)} title={auth.email}>
        <UserRound className="h-4 w-4 shrink-0 text-emerald-600" /> <span className="truncate">{auth.email}</span>
      </button>
      {menu && (
        <div className="absolute right-0 z-50 mt-2 w-48 rounded-2xl border border-ink-100 bg-white p-1.5 shadow-xl">
          <button
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-ink-700 hover:bg-ink-50"
            onClick={async () => {
              setMenu(false)
              await auth.signOut()
              window.location.reload()
            }}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}

function AwsStatus() {
  const [h, setH] = useState<Health | null>(null)
  useEffect(() => {
    api.health().then(setH).catch(() => setH(null))
  }, [])
  if (!h) return null
  const onAws = h.runtime.platform === 'aws-lambda'
  const items = [
    onAws ? `AWS Lambda · ${h.runtime.region}` : 'Local dev server',
    h.integrations.plans_backend === 'dynamodb' ? 'Plans in Amazon DynamoDB' : 'Plans in local file',
    h.integrations.bedrock ? 'Explanations: Amazon Bedrock' : 'Explanations: rule-based',
    h.integrations.cognito ? 'Sign-in: Amazon Cognito' : null,
    h.integrations.s3_archive ? 'Data archive: Amazon S3' : null,
  ].filter(Boolean)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-400">
      <span className={`chip ${onAws ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' : 'bg-ink-50 text-ink-500'}`}>
        <Cloud className="h-3 w-3" /> {onAws ? 'Running on AWS' : 'Running locally'}
      </span>
      {items.map((i) => (
        <span key={i as string}>{i}</span>
      ))}
    </div>
  )
}

export default function Layout() {
  const [open, setOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const { pathname } = useLocation()
  const isLanding = pathname === '/'
  useEffect(() => {
    setOpen(false)
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-xl ${
          isLanding ? 'border-transparent bg-white/60' : 'border-ink-100 bg-white/80'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    isActive ? 'bg-ink-900 text-white' : 'text-ink-500 hover:bg-ink-50 hover:text-ink-900'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <AccountButton onSignIn={() => setAuthOpen(true)} />
            <Link to="/plan" className="btn-primary">
              Find my window
            </Link>
          </div>
          <button className="rounded-xl p-2 text-ink-700 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && (
          <nav className="border-t border-ink-100 bg-white px-4 py-3 md:hidden">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold ${isActive ? 'bg-ink-900 text-white' : 'text-ink-700'}`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
            <div className="px-2 pt-2">
              <AccountButton onSignIn={() => setAuthOpen(true)} />
            </div>
          </nav>
        )}
      </header>
      {authOpen && <AuthDialog onClose={() => setAuthOpen(false)} />}
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-ink-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-xs text-ink-500 sm:px-6 md:flex-row md:items-center md:justify-between">
          <Logo />
          <p className="max-w-2xl leading-relaxed">
            Weather: <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>. Air quality:
            Open-Meteo / Copernicus CAMS model and, when configured,{' '}
            <a className="underline" href="https://airquality.cpcb.gov.in/" target="_blank" rel="noreferrer">CPCB</a> stations. Maps ©{' '}
            <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors.
            Suitability scores compare conditions; they are not medical or safety advice.
          </p>
        </div>
        <div className="mx-auto max-w-7xl px-4 pb-6 sm:px-6">
          <AwsStatus />
        </div>
      </footer>
    </div>
  )
}
