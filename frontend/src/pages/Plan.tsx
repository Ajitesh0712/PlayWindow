import { ArrowRight, Clock, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import LocationPicker from '../components/LocationPicker'
import { InfoTip } from '../components/ui'
import { ACTIVITIES, PRESETS } from '../lib/activities'
import { dayLabel, localISODate } from '../lib/format'
import { loadRequest, saveRequest, takePrefill } from '../lib/session'
import type { ActivityKey, Place, RecommendationRequest, TimePreset } from '../lib/types'

const hourLabel = (h: number) => (h === 0 || h === 24 ? '12 AM' : h === 12 ? '12 PM' : h < 12 ? `${h} AM` : `${h - 12} PM`)

export default function Plan() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const last = loadRequest()

  const [activity, setActivity] = useState<ActivityKey>((params.get('activity') as ActivityKey) || last?.activity || 'running')
  const [duration, setDuration] = useState<1 | 2 | 3>(last?.duration_hours ?? 2)
  const days = useMemo(() => Array.from({ length: 4 }, (_, i) => localISODate(new Date(Date.now() + i * 86400000))), [])
  const [day, setDay] = useState<string>(last && days.includes(last.date) ? last.date : days[new Date().getHours() >= 18 ? 1 : 0])
  const [preset, setPreset] = useState<TimePreset>(last?.time_window.preset ?? 'morning')
  const [customStart, setCustomStart] = useState(last?.time_window.start_hour ?? 7)
  const [customEnd, setCustomEnd] = useState(last?.time_window.end_hour ?? 11)
  const [locations, setLocations] = useState<Place[]>(last?.locations ?? [])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const p = takePrefill()
    if (p) setLocations((cur) => (cur.some((c) => c.name === p.name) ? cur : [...cur, { ...p, id: `loc${Date.now().toString(36)}` }].slice(-3)))
  }, [])

  const windowHours = preset === 'custom' ? customEnd - customStart : (() => {
    const p = PRESETS.find((x) => x.key === preset)!
    return p.end - p.start
  })()

  const submit = () => {
    setError(null)
    if (locations.length === 0) return setError('Add at least one location.')
    if (windowHours < duration) return setError('Your time range is shorter than the activity duration.')
    const req: RecommendationRequest = {
      activity,
      duration_hours: duration,
      date: day,
      time_window: preset === 'custom' ? { preset, start_hour: customStart, end_hour: customEnd } : { preset },
      locations: locations.map((l, i) => ({ id: l.id ?? `loc${i + 1}`, name: l.name.trim() || `Location ${i + 1}`, lat: l.lat, lon: l.lon })),
    }
    saveRequest(req)
    nav('/results', { state: req })
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="label">Plan an activity</div>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">What are you planning?</h1>
      <p className="mt-2 text-ink-500">We’ll score every possible time window and rank them for you.</p>

      <div className="mt-8 space-y-6">
        {/* Activity */}
        <section className="card p-6">
          <div className="mb-4 flex items-center gap-2 font-bold">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-ink-900 text-xs text-white">1</span> Activity
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {ACTIVITIES.map(({ key, label, icon: Icon }) => {
              const on = activity === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActivity(key)}
                  aria-pressed={on}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-sm font-semibold transition ${
                    on ? 'border-transparent bg-ink-900 text-white shadow-lg' : 'border-ink-100 bg-white text-ink-700 hover:border-ink-300'
                  }`}
                >
                  <Icon className={`h-6 w-6 ${on ? 'text-emerald-300' : 'text-emerald-500'}`} />
                  {label}
                </button>
              )
            })}
          </div>
        </section>

        {/* Duration & day */}
        <section className="card grid gap-6 p-6 md:grid-cols-2">
          <div>
            <div className="mb-4 flex items-center gap-2 font-bold">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-ink-900 text-xs text-white">2</span> Duration
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-ink-50 p-1.5">
              {([1, 2, 3] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className={`rounded-xl py-2.5 text-sm font-semibold transition ${duration === d ? 'bg-white text-ink-900 shadow' : 'text-ink-500'}`}
                >
                  {d} hour{d > 1 ? 's' : ''}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-4 font-bold">Day</div>
            <div className="grid grid-cols-4 gap-2">
              {days.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDay(d)}
                  className={`rounded-xl border py-2.5 text-xs font-semibold transition sm:text-sm ${
                    day === d ? 'border-sky-400 bg-sky-50 text-sky-800' : 'border-ink-100 text-ink-600 hover:border-ink-300'
                  }`}
                >
                  {dayLabel(d)}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Location */}
        <section className="card p-6">
          <div className="mb-1 flex items-center gap-2 font-bold">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-ink-900 text-xs text-white">3</span> Location
          </div>
          <p className="mb-4 text-sm text-ink-500">Add up to three places to compare. Delhi NCR only for now.</p>
          <LocationPicker value={locations} onChange={setLocations} />
        </section>

        {/* Time */}
        <section className="card p-6">
          <div className="mb-4 flex items-center gap-2 font-bold">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-ink-900 text-xs text-white">4</span> Preferred time
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[...PRESETS, { key: 'custom', label: 'Custom', range: 'Pick hours' } as const].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPreset(p.key)}
                className={`rounded-2xl border p-4 text-left transition ${
                  preset === p.key ? 'border-emerald-400 bg-emerald-50/60 ring-4 ring-emerald-100' : 'border-ink-100 hover:border-ink-300'
                }`}
              >
                <div className="font-bold">{p.label}</div>
                <div className="mt-0.5 text-xs text-ink-500">{p.range}</div>
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="mt-4 flex flex-wrap items-center gap-3 fade-up">
              <Clock className="h-4 w-4 text-ink-400" />
              <select className="input w-auto" value={customStart} onChange={(e) => setCustomStart(+e.target.value)} aria-label="Start hour">
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>{hourLabel(h)}</option>
                ))}
              </select>
              <span className="text-sm text-ink-500">to</span>
              <select className="input w-auto" value={customEnd} onChange={(e) => setCustomEnd(+e.target.value)} aria-label="End hour">
                {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => (
                  <option key={h} value={h}>{hourLabel(h)}</option>
                ))}
              </select>
            </div>
          )}
          <div className="mt-4">
            <InfoTip>
              We generate overlapping {duration}-hour slots that start every hour inside your range
              {windowHours >= duration ? ` (${windowHours - duration + 1} per location)` : ''}. Slots that have already started today are skipped.
            </InfoTip>
          </div>
        </section>

        {error && <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p>}

        <div className="sticky bottom-4 z-20 flex justify-end">
          <button className="btn-primary px-8 py-4 text-base shadow-xl" onClick={submit}>
            <Sparkles className="h-5 w-5" /> Find My Best Window <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
