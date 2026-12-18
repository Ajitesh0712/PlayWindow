import { CalendarCheck, Compass, LayoutDashboard, Menu, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'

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

export default function Layout() {
  const [open, setOpen] = useState(false)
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
          <div className="hidden md:block">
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
          </nav>
        )}
      </header>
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
      </footer>
    </div>
  )
}
