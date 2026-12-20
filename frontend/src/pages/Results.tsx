import {
  AlertTriangle, ArrowLeft, CloudFog, Snowflake, BookmarkCheck, BookmarkPlus, Brain, ChevronDown, Columns3, FlaskConical, Info, MapPin, Moon, Pencil, Sparkles, Trophy, X,
} from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Marker, Popup } from 'react-leaflet'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { locationColor } from '../components/LocationPicker'
import { BaseMap, numberIcon } from '../components/maps'
import { ComponentBars, ConfidenceFactors, MetricGrid, StationLine } from '../components/SlotParts'
import { ConfidenceBadge, DemoBanner, ErrorState, ScoreRing, Skeleton, SourceNote, Spinner } from '../components/ui'
import { activityMeta } from '../lib/activities'
import { ApiError, api } from '../lib/api'
import { fullDate, scoreTone, timeOf } from '../lib/format'
import { loadRequest, saveRequest } from '../lib/session'
import type { RecommendationRequest, RecommendationResult, Slot } from '../lib/types'

const RANK_LABEL = ['Best option', 'Second best', 'Third best']

export default function Results() {
  const loc = useLocation()
  const nav = useNavigate()
  const [req, setReq] = useState<RecommendationRequest | null>((loc.state as RecommendationRequest) ?? loadRequest())
  const [data, setData] = useState<RecommendationResult | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(false)
  const [compare, setCompare] = useState<string[]>([])
  const [saved, setSaved] = useState<Record<string, string>>({})
  const [toast, setToast] = useState<string | null>(null)

  const run = useCallback(async (r: RecommendationRequest) => {
    setLoading(true)
    setError(null)
    setData(null)
    setCompare([])
    try {
      setData(await api.recommend(r))
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, String(e)))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (req) run(req)
  }, [req, run])

  useEffect(() => {
    api.plans().then((r) => setSaved(Object.fromEntries(r.plans.map((p) => [p.slot.id, p.id])))).catch(() => {})
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(t)
  }, [toast])

  const toggleCompare = (id: string) =>
    setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 3 ? [...c.slice(1), id] : [...c, id]))

  const save = async (s: Slot) => {
    if (!data) return
    if (saved[s.id]) {
      try {
        await api.deletePlan(saved[s.id])
        setSaved(({ [s.id]: _, ...rest }) => rest)
        setToast('Removed from My Plans')
      } catch (e) {
        setToast((e as Error).message)
      }
      return
    }
    try {
      const plan = await api.savePlan({
        activity: data.request.activity,
        activity_label: data.request.activity_label,
        duration_hours: data.request.duration_hours,
        location: { id: s.location_id, name: s.location_name, lat: s.lat, lon: s.lon },
        slot: s,
        demo: data.request.demo,
      })
      setSaved((m) => ({ ...m, [s.id]: plan.id }))
      setToast('Saved to My Plans')
    } catch (e) {
      setToast(`Could not save: ${(e as Error).message}`)
    }
  }

  if (!req) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-2xl font-extrabold">No plan yet</h1>
        <p className="mt-2 text-ink-500">Tell us what you’d like to do first.</p>
        <Link to="/plan" className="btn-primary mt-6">Plan an activity</Link>
      </div>
    )
  }

  const A = activityMeta(req.activity)

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <button onClick={() => nav('/plan')} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink-900">
            <ArrowLeft className="h-4 w-4" /> Edit plan
          </button>
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink-900 text-emerald-300">
              <A.icon className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {A.label} · {req.duration_hours} hour{req.duration_hours > 1 ? 's' : ''}
              </h1>
              <p className="text-sm text-ink-500">
                {fullDate(req.date)} · {data ? `${data.request.time_window.start_hour}:00–${data.request.time_window.end_hour}:00` : req.time_window.preset} ·{' '}
                {req.locations.map((l) => l.name).join(' vs ')}
              </p>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Link to="/plan" className="btn-ghost"><Pencil className="h-4 w-4" /> Change</Link>
        </div>
      </div>

      {loading && <LoadingState />}

      {error && !loading && (
        <div className="mt-8">
          <ErrorState
            title={error.status === 422 ? 'Please adjust your plan' : 'Could not fetch live conditions'}
            message={error.message}
            onRetry={error.status === 422 ? undefined : () => run(req)}
            extra={
              error.status === 422 ? (
                <Link to="/plan" className="btn-dark">Edit plan</Link>
              ) : error.demoAvailable ? (
                <button
                  className="btn-ghost border-fuchsia-200 text-fuchsia-700"
                  onClick={() => {
                    const r = { ...req, demo: true }
                    saveRequest(r)
                    setReq(r)
                  }}
                >
                  <FlaskConical className="h-4 w-4" /> Continue with demonstration data
                </button>
              ) : null
            }
          />
        </div>
      )}

      {data && !loading && (
        <div className="mt-8 space-y-8 fade-up">
          {data.request.demo && <DemoBanner />}
          {data.errors.length > 0 && (
            <div className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Some locations could not be scored: {data.errors.map((e) => `${e.location_name} (${e.error})`).join('; ')}
            </div>
          )}

          <SummaryCard data={data} />

          {/* Top 3 */}
          <section>
            <div className="mb-4 flex items-end justify-between">
              <h2 className="text-xl font-bold tracking-tight">Top windows</h2>
              <span className="text-xs text-ink-400">{data.slots.length} candidate slots scored</span>
            </div>
            <div className="grid gap-5 lg:grid-cols-3">
              {data.top.map((s, i) => (
                <TopCard
                  key={s.id}
                  slot={s}
                  index={i}
                  multi={data.locations.length > 1}
                  locIndex={req.locations.findIndex((l) => l.id === s.location_id)}
                  saved={!!saved[s.id]}
                  onSave={() => save(s)}
                  comparing={compare.includes(s.id)}
                  onCompare={() => toggleCompare(s.id)}
                />
              ))}
            </div>
          </section>

          <ScoreChart data={data} req={req} />

          {data.locations.length > 1 && <LocationCompare data={data} req={req} />}

          <AllSlots data={data} compare={compare} onCompare={toggleCompare} saved={saved} onSave={save} />

          <SourcesPanel data={data} />
        </div>
      )}

      {compare.length > 0 && data && <CompareTray slots={compare.map((id) => data.slots.find((s) => s.id === id)!).filter(Boolean)} onRemove={toggleCompare} onClear={() => setCompare([])} />}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink-900 px-5 py-3 text-sm font-semibold text-white shadow-2xl fade-up">
          {toast} {toast.startsWith('Saved') && <Link to="/plans" className="ml-2 text-emerald-300 underline">View</Link>}
        </div>
      )}
    </div>
  )
}

function LoadingState() {
  return (
    <div className="mt-8 space-y-6">
      <div className="card flex items-center gap-4 p-6">
        <Spinner label="Fetching forecasts and air-quality data, then scoring every window…" />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-96" />)}
      </div>
    </div>
  )
}

function SummaryCard({ data }: { data: RecommendationResult }) {
  const [ai, setAi] = useState<{ text: string; generator: string; note?: string | null } | null>(null)
  const [loading, setLoading] = useState(false)
  const explain = async () => {
    setLoading(true)
    try {
      const r = await api.explain(data, 'ai')
      setAi({ text: r.explanation, generator: r.generator, note: r.note })
    } catch (e) {
      setAi({ text: (e as Error).message, generator: 'error' })
    } finally {
      setLoading(false)
    }
  }
  const best = data.top[0]
  const tone = scoreTone(best.score)
  return (
    <section className="relative overflow-hidden rounded-[2rem] bg-ink-900 p-6 text-white sm:p-8">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-emerald-500/40 to-sky-500/30 blur-3xl" />
      <div className="relative grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
        <div className="flex items-center gap-4">
          <div className="rounded-full bg-white p-1.5"><ScoreRing score={best.score} size={96} stroke={8} /></div>
          <div className="md:hidden">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">Best window</div>
            <div className="text-2xl font-extrabold">{best.label}</div>
          </div>
        </div>
        <div>
          <div className="hidden text-xs font-semibold uppercase tracking-wider text-emerald-300 md:block">Best window · {tone.label}</div>
          <div className="hidden text-3xl font-extrabold tracking-tight md:block">
            {best.label} <span className="text-ink-300">at {best.location_name}</span>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-100">{data.summary}</p>
          {ai && (
            <div className="mt-4 rounded-2xl bg-white/10 p-4 text-sm leading-relaxed text-white fade-up">
              <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-sky-200">
                <Brain className="h-3.5 w-3.5" />
                {ai.generator === 'amazon-bedrock' ? 'AI explanation (Amazon Bedrock) · based only on the scores above' : ai.generator === 'error' ? 'Explanation unavailable' : 'Rule-based explanation'}
              </div>
              {ai.text}
              {ai.note && <div className="mt-2 text-xs text-ink-300">{ai.note}</div>}
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button className="btn bg-white text-ink-900 hover:bg-ink-100" onClick={explain} disabled={loading}>
              <Sparkles className="h-4 w-4 text-emerald-500" /> {loading ? 'Explaining…' : 'Explain these results'}
            </button>
            <span className="text-xs text-ink-300">{data.disclaimer}</span>
          </div>
        </div>
      </div>
    </section>
  )
}

function TopCard({
  slot, index, multi, locIndex, saved, onSave, comparing, onCompare,
}: {
  slot: Slot; index: number; multi: boolean; locIndex: number; saved: boolean; onSave: () => void; comparing: boolean; onCompare: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <article className={`card card-hover flex flex-col p-5 ${index === 0 ? 'ring-2 ring-emerald-300' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className={`chip ${index === 0 ? 'bg-emerald-500 text-white' : 'bg-ink-100 text-ink-700'}`}>
            {index === 0 && <Trophy className="h-3.5 w-3.5" />} {RANK_LABEL[index]}
          </span>
          <div className="mt-3 text-2xl font-extrabold tracking-tight">{slot.label}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-500">
            {multi && <span className="h-2.5 w-2.5 rounded-full" style={{ background: locationColor(Math.max(locIndex, 0)) }} />}
            <MapPin className="h-3.5 w-3.5" /> {slot.location_name}
          </div>
        </div>
        <ScoreRing score={slot.score} />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <ConfidenceBadge level={slot.confidence.level} score={slot.confidence.score} />
        {!slot.daylight && <span className="chip bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"><Moon className="h-3 w-3" /> Partly dark</span>}
        {slot.missing.length > 0 && <span className="chip bg-amber-50 text-amber-700 ring-1 ring-amber-200">Missing: {slot.missing.join(', ')}</span>}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink-600">{slot.explanation}</p>
      {slot.flags.filter((f) => /Fog|Cold/.test(f)).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {slot.flags.filter((f) => /Fog|Cold/.test(f)).map((f) => (
            <span key={f} className="chip bg-sky-50 text-sky-800 ring-1 ring-sky-200">
              {f.startsWith('Fog') ? <CloudFog className="h-3 w-3" /> : <Snowflake className="h-3 w-3" />} {f}
            </span>
          ))}
        </div>
      )}
      <div className="mt-4"><MetricGrid slot={slot} /></div>
      <div className="mt-4"><StationLine slot={slot} /></div>
      <button className="mt-4 flex items-center gap-1 text-xs font-semibold text-sky-700" onClick={() => setOpen((o) => !o)}>
        <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} /> Score breakdown & confidence
      </button>
      {open && (
        <div className="mt-3 space-y-4 rounded-2xl bg-ink-50 p-4 fade-up">
          <ComponentBars slot={slot} />
          <div>
            <div className="label mb-1.5">Confidence {slot.confidence.score}/100</div>
            <ConfidenceFactors slot={slot} />
          </div>
        </div>
      )}
      <div className="mt-auto flex gap-2 pt-5">
        <button className={saved ? 'btn-ghost flex-1 border-emerald-300 text-emerald-700' : 'btn-dark flex-1'} onClick={onSave}>
          {saved ? <BookmarkCheck className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />} {saved ? 'Saved' : 'Save plan'}
        </button>
        <button className={`btn-ghost ${comparing ? 'border-sky-400 bg-sky-50 text-sky-700' : ''}`} onClick={onCompare} aria-pressed={comparing}>
          <Columns3 className="h-4 w-4" /> Compare
        </button>
      </div>
    </article>
  )
}

function ScoreChart({ data, req }: { data: RecommendationResult; req: RecommendationRequest }) {
  const rows = useMemo(() => {
    const byStart = new Map<string, Record<string, number | string>>()
    for (const s of data.slots) {
      const k = timeOf(s.start)
      const row = byStart.get(k) ?? { start: k }
      row[s.location_id] = s.score
      row[`${s.location_id}_pm`] = s.metrics.pm25 ?? 0
      byStart.set(k, row)
    }
    return [...byStart.values()].sort((a, b) => String(a.start).localeCompare(String(b.start)))
  }, [data])
  return (
    <section className="card p-6">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight">Score by start time</h2>
        <span className="text-xs text-ink-400">Each point is a {data.request.duration_hours}-hour slot starting at that time</span>
      </div>
      <div className="mt-4 h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ left: -16, right: 8, top: 8 }}>
            <CartesianGrid stroke="#e8edf4" vertical={false} />
            <XAxis dataKey="start" tick={{ fontSize: 12, fill: '#8392a9' }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#8392a9' }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ borderRadius: 16, border: '1px solid #e8edf4', fontSize: 12 }} formatter={(v) => [`${Math.round(Number(v))}/100`]} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {data.locations.map((l) => {
              const idx = req.locations.findIndex((x) => x.id === l.id)
              return (
                <Line key={l.id} type="monotone" dataKey={l.id} name={l.name} stroke={locationColor(Math.max(idx, 0))} strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              )
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function LocationCompare({ data, req }: { data: RecommendationResult; req: RecommendationRequest }) {
  const best = Math.max(...data.locations.map((l) => l.best_score ?? 0))
  return (
    <section>
      <h2 className="mb-4 text-xl font-bold tracking-tight">Location comparison</h2>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-3">
          {data.locations.map((l) => {
            const idx = req.locations.findIndex((x) => x.id === l.id)
            const bs = data.slots.find((s) => s.id === l.best_slot_id)
            return (
              <div key={l.id} className="card flex items-center gap-4 p-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ background: locationColor(Math.max(idx, 0)) }}>
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-bold">
                    {l.name} {l.best_score === best && <span className="chip bg-emerald-50 text-emerald-700">Top location</span>}
                  </div>
                  <div className="text-xs text-ink-500">
                    Best {bs?.label ?? '—'} · average {l.average_score?.toFixed(0) ?? '—'} across {l.slot_count} slots
                    {l.station && ` · station ${l.station.distance_km.toFixed(1)} km`}
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100">
                    <div className="h-full rounded-full" style={{ width: `${l.best_score ?? 0}%`, background: locationColor(Math.max(idx, 0)) }} />
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-extrabold">{l.best_score?.toFixed(0) ?? '—'}</div>
                  <div className="text-[11px] text-ink-400">best score</div>
                </div>
              </div>
            )
          })}
          <p className="flex items-start gap-2 text-xs text-ink-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Air-quality forecasts come from a ~40 km model grid, so locations close together often share the same values. Differences mostly come from weather.
          </p>
        </div>
        <BaseMap className="h-80 lg:h-full lg:min-h-80" fit={data.locations.map((l) => [l.lat, l.lon])}>
          {data.locations.map((l) => {
            const idx = req.locations.findIndex((x) => x.id === l.id)
            return (
              <Marker key={l.id} position={[l.lat, l.lon]} icon={numberIcon(idx + 1, locationColor(Math.max(idx, 0)))}>
                <Popup>
                  <b>{l.name}</b>
                  <br />Best score {l.best_score?.toFixed(0)}
                </Popup>
              </Marker>
            )
          })}
        </BaseMap>
      </div>
    </section>
  )
}

type SortKey = 'rank' | 'start' | 'confidence'

function AllSlots({
  data, compare, onCompare, saved, onSave,
}: {
  data: RecommendationResult; compare: string[]; onCompare: (id: string) => void; saved: Record<string, string>; onSave: (s: Slot) => void
}) {
  const [sort, setSort] = useState<SortKey>('rank')
  const [filter, setFilter] = useState<string>('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const rows = useMemo(() => {
    let r = data.slots.filter((s) => filter === 'all' || s.location_id === filter)
    r = [...r].sort((a, b) =>
      sort === 'rank' ? a.rank - b.rank : sort === 'start' ? a.start.localeCompare(b.start) || a.rank - b.rank : b.confidence.score - a.confidence.score,
    )
    return r
  }, [data, sort, filter])
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-ink-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">All time slots</h2>
          <p className="text-xs text-ink-400">Tick up to three to compare side by side. Click a row for the breakdown.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.locations.length > 1 && (
            <select className="input w-auto py-2" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by location">
              <option value="all">All locations</option>
              {data.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          )}
          <select className="input w-auto py-2" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort">
            <option value="rank">Sort: best score</option>
            <option value="start">Sort: start time</option>
            <option value="confidence">Sort: confidence</option>
          </select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-ink-50 text-left text-xs text-ink-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Compare</th>
              <th className="px-2 py-3 font-semibold">#</th>
              <th className="px-2 py-3 font-semibold">Slot</th>
              {data.locations.length > 1 && <th className="px-2 py-3 font-semibold">Location</th>}
              <th className="px-2 py-3 font-semibold">Score</th>
              <th className="px-2 py-3 font-semibold">Temp</th>
              <th className="px-2 py-3 font-semibold">PM2.5 / PM10</th>
              <th className="px-2 py-3 font-semibold">Humidity</th>
              <th className="px-2 py-3 font-semibold">Wind</th>
              <th className="px-2 py-3 font-semibold">Rain</th>
              <th className="px-2 py-3 font-semibold">Visibility</th>
              <th className="px-2 py-3 font-semibold">Confidence</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const t = scoreTone(s.score)
              const m = s.metrics
              const isOpen = expanded === s.id
              return (
                <Fragment key={s.id}>
                  <tr className={`cursor-pointer border-t border-ink-100 transition hover:bg-ink-50/60 ${isOpen ? 'bg-ink-50/60' : ''}`} onClick={() => setExpanded(isOpen ? null : s.id)}>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={compare.includes(s.id)} onChange={() => onCompare(s.id)} aria-label={`Compare ${s.label}`} />
                    </td>
                    <td className="px-2 py-3 font-semibold text-ink-400">{s.rank}</td>
                    <td className="px-2 py-3 font-bold">{s.label}{!s.daylight && <Moon className="ml-1 inline h-3 w-3 text-indigo-400" />}</td>
                    {data.locations.length > 1 && <td className="px-2 py-3 text-ink-600">{s.location_name}</td>}
                    <td className="px-2 py-3"><span className={`chip ${t.soft} font-bold`}>{Math.round(s.score)}</span></td>
                    <td className="px-2 py-3 tabular-nums">{m.temperature?.toFixed(0) ?? '—'}°C</td>
                    <td className="px-2 py-3 tabular-nums">{m.pm25?.toFixed(0) ?? '—'} / {m.pm10?.toFixed(0) ?? '—'}</td>
                    <td className="px-2 py-3 tabular-nums">{m.humidity?.toFixed(0) ?? '—'}%</td>
                    <td className="px-2 py-3 tabular-nums">{m.wind_speed?.toFixed(0) ?? '—'} km/h</td>
                    <td className="px-2 py-3 tabular-nums">{m.rain_probability?.toFixed(0) ?? '—'}%</td>
                    <td className="px-2 py-3 tabular-nums">{m.visibility_m !== null ? `${(m.visibility_m / 1000).toFixed(1)} km` : 'n/a'}</td>
                    <td className="px-2 py-3"><ConfidenceBadge level={s.confidence.level} score={s.confidence.score} /></td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <button className="rounded-full p-2 text-ink-500 hover:bg-white hover:text-emerald-600" onClick={() => onSave(s)} title={saved[s.id] ? 'Remove from plans' : 'Save plan'}>
                        {saved[s.id] ? <BookmarkCheck className="h-4 w-4 text-emerald-600" /> : <BookmarkPlus className="h-4 w-4" />}
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-ink-50/60">
                      <td colSpan={13} className="px-6 pb-5">
                        <div className="grid gap-5 rounded-2xl bg-white p-5 md:grid-cols-3">
                          <div className="md:col-span-1">
                            <div className="label mb-2">Why</div>
                            <p className="text-sm leading-relaxed text-ink-600">{s.explanation}</p>
                          </div>
                          <div>
                            <div className="label mb-2">Score breakdown</div>
                            <ComponentBars slot={s} />
                          </div>
                          <div className="space-y-3">
                            <div className="label">Confidence {s.confidence.score}/100</div>
                            <ConfidenceFactors slot={s} />
                            <StationLine slot={s} />
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function CompareTray({ slots, onRemove, onClear }: { slots: Slot[]; onRemove: (id: string) => void; onClear: () => void }) {
  const [open, setOpen] = useState(true)
  const rows: { label: string; get: (s: Slot) => string; best?: (s: Slot) => number }[] = [
    { label: 'Score', get: (s) => `${Math.round(s.score)}/100`, best: (s) => s.score },
    { label: 'Location', get: (s) => s.location_name },
    { label: 'Temperature', get: (s) => `${s.metrics.temperature?.toFixed(0) ?? '—'}°C (feels ${s.metrics.feels_like?.toFixed(0) ?? '—'}°)` },
    { label: 'PM2.5 / PM10', get: (s) => `${s.metrics.pm25?.toFixed(0) ?? '—'} / ${s.metrics.pm10?.toFixed(0) ?? '—'} µg/m³`, best: (s) => -(s.metrics.pm25 ?? 999) },
    { label: 'Indicative AQI', get: (s) => `${s.metrics.naqi_indicative ?? '—'} (${s.metrics.naqi_category ?? 'n/a'})` },
    { label: 'Humidity', get: (s) => `${s.metrics.humidity?.toFixed(0) ?? '—'}%` },
    { label: 'Wind', get: (s) => `${s.metrics.wind_speed?.toFixed(0) ?? '—'} km/h` },
    { label: 'Rain chance', get: (s) => `${s.metrics.rain_probability?.toFixed(0) ?? '—'}%`, best: (s) => -(s.metrics.rain_probability ?? 999) },
    { label: 'Visibility', get: (s) => (s.metrics.visibility_m !== null ? `${(s.metrics.visibility_m / 1000).toFixed(1)} km` : 'n/a') },
    { label: 'Confidence', get: (s) => `${s.confidence.level} (${s.confidence.score})`, best: (s) => s.confidence.score },
    { label: 'Station', get: (s) => (s.station ? `${s.station.name}, ${s.station.distance_km.toFixed(1)} km` : '—') },
  ]
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-100 bg-white/95 shadow-[0_-12px_40px_-20px_rgba(11,27,51,.35)] backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex items-center justify-between py-3">
          <button className="flex items-center gap-2 text-sm font-bold" onClick={() => setOpen((o) => !o)}>
            <Columns3 className="h-4 w-4 text-sky-500" /> Comparing {slots.length} slot{slots.length > 1 ? 's' : ''}
            <ChevronDown className={`h-4 w-4 transition ${open ? '' : 'rotate-180'}`} />
          </button>
          <button className="text-xs font-semibold text-ink-500 hover:text-rose-600" onClick={onClear}>Clear</button>
        </div>
        {open && (
          <div className="max-h-[50vh] overflow-auto pb-4">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr>
                  <th className="w-36" />
                  {slots.map((s) => (
                    <th key={s.id} className="px-3 pb-2 text-left">
                      <div className="flex items-center justify-between gap-2 rounded-2xl bg-ink-50 px-3 py-2">
                        <span>
                          <span className="block font-extrabold">{s.label}</span>
                          <span className="block text-xs font-medium text-ink-400">#{s.rank}</span>
                        </span>
                        <button onClick={() => onRemove(s.id)} className="rounded-full p-1 text-ink-400 hover:text-rose-600" aria-label="Remove"><X className="h-4 w-4" /></button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const bestVal = r.best ? Math.max(...slots.map(r.best)) : null
                  return (
                    <tr key={r.label} className="border-t border-ink-100">
                      <td className="py-2 text-xs font-semibold text-ink-400">{r.label}</td>
                      {slots.map((s) => (
                        <td key={s.id} className={`px-3 py-2 ${r.best && slots.length > 1 && r.best(s) === bestVal ? 'font-bold text-emerald-700' : 'text-ink-700'}`}>{r.get(s)}</td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function SourcesPanel({ data }: { data: RecommendationResult }) {
  return (
    <section className="card space-y-3 p-6 text-sm">
      <h2 className="text-lg font-bold">Data sources & method</h2>
      <SourceNote source={data.sources.weather} label="Weather" />
      <SourceNote source={data.sources.air_quality} label="Air quality" />
      <div className="text-xs text-ink-500">
        <b className="text-ink-700">Monitoring stations:</b>{' '}
        {data.stations_live ? 'CPCB live readings via data.gov.in (shown for context, never copied onto a location).' : data.stations_note ?? 'No live station feed configured.'}
      </div>
      <div className="grid gap-4 pt-2 text-xs leading-relaxed text-ink-500 md:grid-cols-2">
        <div>
          <b className="text-ink-700">How the score works.</b> Each slot gets a 0–100 score for air quality, temperature (feels-like), rain, humidity,
          wind and visibility. They are combined with {data.request.activity_label.toLowerCase()} weights:{' '}
          {Object.entries(data.profile.weights)
            .filter(([, w]) => w > 0)
            .map(([k, w]) => `${k} ${Math.round(w * 100)}%`)
            .join(', ')}
          . Missing variables are left out and the remaining weights re-normalised; they lower confidence instead of being guessed.
          {data.profile.needs_daylight && ' Slots in darkness are multiplied by 0.6 because this activity needs daylight.'}
        </div>
        <div>
          <b className="text-ink-700">Indicative AQI.</b> We apply CPCB National AQI breakpoints (defined for 24-hour averages) to hourly model PM2.5/PM10
          values. It is a guide for comparing slots, not an official AQI. Generated {data.generated_at.replace('T', ' ')} ({data.timezone}).
        </div>
      </div>
    </section>
  )
}
