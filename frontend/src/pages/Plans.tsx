import { CalendarCheck, Columns3, FlaskConical, MapPin, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MetricGrid } from '../components/SlotParts'
import { ConfidenceBadge, ErrorState, ScoreRing, Skeleton } from '../components/ui'
import { activityMeta } from '../lib/activities'
import { api } from '../lib/api'
import { dayLabel, fmt, localISODate } from '../lib/format'
import { useAuth } from '../lib/auth'
import { saveRequest } from '../lib/session'
import type { SavedPlan } from '../lib/types'

export default function Plans() {
  const nav = useNavigate()
  const auth = useAuth()
  const [plans, setPlans] = useState<SavedPlan[] | null>(null)
  const [backend, setBackend] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [confirming, setConfirming] = useState<string | null>(null)
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming')

  const load = useCallback(() => {
    setError(null)
    api
      .plans()
      .then((r) => {
        setPlans(r.plans)
        setBackend(r.backend)
      })
      .catch((e) => setError(e.message))
    // reload when the signed-in user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.email])
  useEffect(load, [load])

  const now = localISODate() + 'T' + String(new Date().getHours()).padStart(2, '0') + ':00'
  const upcoming = useMemo(() => (plans ?? []).filter((p) => p.slot.end > now), [plans, now])
  const past = useMemo(() => (plans ?? []).filter((p) => p.slot.end <= now).reverse(), [plans, now])
  const list = tab === 'upcoming' ? upcoming : past
  const compared = (plans ?? []).filter((p) => selected.includes(p.id))

  const remove = async (id: string) => {
    try {
      await api.deletePlan(id)
      setPlans((p) => (p ?? []).filter((x) => x.id !== id))
      setSelected((s) => s.filter((x) => x !== id))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setConfirming(null)
    }
  }

  const recheck = (p: SavedPlan) => {
    const start = +p.slot.start.slice(11, 13)
    const req = {
      activity: p.activity,
      duration_hours: p.duration_hours as 1 | 2 | 3,
      date: p.slot.start.slice(0, 10),
      time_window: { preset: 'custom' as const, start_hour: Math.max(0, start - 2), end_hour: Math.min(24, start + p.duration_hours + 2) },
      locations: [{ id: p.location.id ?? 'loc1', name: p.location.name, lat: p.location.lat, lon: p.location.lon }],
    }
    saveRequest(req)
    nav('/results', { state: req })
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="label">My plans</div>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Saved activity plans</h1>
          <p className="mt-1 text-sm text-ink-500">
            Conditions were captured when you saved. Use “Re-check” for the latest forecast.
            {backend && (
              <span className="text-ink-400">
                {' '}· Stored in {backend === 'dynamodb' ? 'Amazon DynamoDB' : 'local server storage'}
                {auth.email ? ` for ${auth.email}.` : ' for this browser.'}
              </span>
            )}
            {auth.enabled && !auth.email && <span className="text-ink-400"> Sign in to keep plans across devices.</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <div className="flex rounded-full bg-white p-1 ring-1 ring-ink-100">
            {(['upcoming', 'past'] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize ${tab === t ? 'bg-ink-900 text-white' : 'text-ink-500'}`}>
                {t} ({t === 'upcoming' ? upcoming.length : past.length})
              </button>
            ))}
          </div>
          <button className="btn-ghost" onClick={load} aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button>
        </div>
      </div>

      {error && <div className="mt-6"><ErrorState message={error} onRetry={load} /></div>}

      {compared.length >= 2 && (
        <section className="card mt-6 overflow-x-auto p-5 fade-up">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-bold"><Columns3 className="h-4 w-4 text-sky-500" /> Comparing saved options</h2>
            <button className="text-xs font-semibold text-ink-500" onClick={() => setSelected([])}>Clear</button>
          </div>
          <div className="grid min-w-[600px] gap-4" style={{ gridTemplateColumns: `repeat(${compared.length}, minmax(0,1fr))` }}>
            {compared.map((p) => {
              const best = Math.max(...compared.map((c) => c.slot.score)) === p.slot.score
              return (
                <div key={p.id} className={`rounded-2xl border p-4 ${best ? 'border-emerald-300 bg-emerald-50/40' : 'border-ink-100'}`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-ink-400">{activityMeta(p.activity).label} · {dayLabel(p.slot.start.slice(0, 10))}</div>
                      <div className="text-lg font-extrabold">{p.slot.label}</div>
                      <div className="text-xs text-ink-500">{p.location.name}</div>
                    </div>
                    <ScoreRing score={p.slot.score} size={56} stroke={5} />
                  </div>
                  <div className="mt-3"><MetricGrid slot={p.slot} compact /></div>
                  <div className="mt-3"><ConfidenceBadge level={p.slot.confidence.level} score={p.slot.confidence.score} /></div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <div className="mt-6 space-y-3">
        {plans === null && !error && [0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}
        {plans !== null && list.length === 0 && (
          <div className="card flex flex-col items-center gap-3 p-12 text-center">
            <CalendarCheck className="h-10 w-10 text-ink-300" />
            <div className="font-bold">{tab === 'upcoming' ? 'No upcoming plans' : 'No past plans'}</div>
            <p className="text-sm text-ink-500">Save a recommended window from the results page and it will show up here.</p>
            <Link to="/plan" className="btn-primary mt-2">Plan an activity</Link>
          </div>
        )}
        {list.map((p) => {
          const A = activityMeta(p.activity)
          const isSel = selected.includes(p.id)
          return (
            <div key={p.id} className={`card flex flex-col gap-4 p-5 sm:flex-row sm:items-center ${isSel ? 'ring-2 ring-sky-300' : ''}`}>
              <label className="flex items-center gap-3 sm:w-auto">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-sky-500"
                  checked={isSel}
                  onChange={() => setSelected((s) => (isSel ? s.filter((x) => x !== p.id) : [...s, p.id].slice(-3)))}
                  aria-label="Select to compare"
                />
                <ScoreRing score={p.slot.score} size={64} stroke={6} />
              </label>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip bg-ink-900 text-white"><A.icon className="h-3.5 w-3.5" /> {A.label}</span>
                  <span className="text-lg font-extrabold">{dayLabel(p.slot.start.slice(0, 10))} · {p.slot.label}</span>
                  {p.demo && <span className="chip bg-fuchsia-50 text-fuchsia-700"><FlaskConical className="h-3 w-3" /> Demo data</span>}
                </div>
                <div className="mt-1 flex items-center gap-1 text-sm text-ink-500"><MapPin className="h-3.5 w-3.5" /> {p.location.name}</div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
                  <span>{fmt(p.slot.metrics.temperature, 0, '°C')}</span>
                  <span>PM2.5 {fmt(p.slot.metrics.pm25, 0)}</span>
                  <span>Humidity {fmt(p.slot.metrics.humidity, 0, '%')}</span>
                  <span>Wind {fmt(p.slot.metrics.wind_speed, 0, ' km/h')}</span>
                  <span>Rain {fmt(p.slot.metrics.rain_probability, 0, '%')}</span>
                  <ConfidenceBadge level={p.slot.confidence.level} score={p.slot.confidence.score} />
                </div>
                <div className="mt-1 text-[11px] text-ink-400">Saved {new Date(p.created_at).toLocaleString('en-IN')}</div>
              </div>
              <div className="flex gap-2">
                {tab === 'upcoming' && <button className="btn-ghost" onClick={() => recheck(p)}><RefreshCw className="h-4 w-4" /> Re-check</button>}
                {confirming === p.id ? (
                  <>
                    <button className="btn bg-rose-600 text-white hover:bg-rose-700" onClick={() => remove(p.id)}>Delete</button>
                    <button className="btn-ghost" onClick={() => setConfirming(null)}>Keep</button>
                  </>
                ) : (
                  <button className="btn-ghost text-rose-600" onClick={() => setConfirming(p.id)} aria-label="Delete plan"><Trash2 className="h-4 w-4" /></button>
                )}
              </div>
            </div>
          )
        })}
        {list.length > 1 && selected.length < 2 && <p className="text-center text-xs text-ink-400">Tick two or three plans to compare them side by side.</p>}
      </div>
    </div>
  )
}
