import { ArrowRight, CalendarCheck, CloudSun, Droplets, MapPin, Radio, RefreshCw, Thermometer, Wind } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import LocationPicker from '../components/LocationPicker'
import { AqiChip, ConfidenceBadge, ErrorState, ScoreRing, SectionTitle, Skeleton, SourceNote } from '../components/ui'
import { ACTIVITIES, activityMeta } from '../lib/activities'
import { api } from '../lib/api'
import type { AirResponse, WeatherResponse } from '../lib/api'
import { dayLabel, fmt, localISODate, naqiCategory, weatherCodeLabel } from '../lib/format'
import { saveRequest } from '../lib/session'
import type { ActivityKey, Place, RecommendationRequest, RecommendationResult, SavedPlan } from '../lib/types'
import { getHome, setHome } from '../lib/user'

function upcomingRequest(activity: ActivityKey, home: Place): RecommendationRequest {
  const now = new Date()
  const h = now.getHours()
  if (h <= 18) {
    return {
      activity,
      duration_hours: 1,
      date: localISODate(now),
      time_window: { preset: 'custom', start_hour: Math.max(6, h + 1), end_hour: 21 },
      locations: [{ id: 'home', name: home.name, lat: home.lat, lon: home.lon }],
    }
  }
  return {
    activity,
    duration_hours: 1,
    date: localISODate(new Date(now.getTime() + 86400000)),
    time_window: { preset: 'custom', start_hour: 6, end_hour: 21 },
    locations: [{ id: 'home', name: home.name, lat: home.lat, lon: home.lon }],
  }
}

export default function Dashboard() {
  const nav = useNavigate()
  const [home, setHomeState] = useState<Place>(getHome())
  const [editing, setEditing] = useState(false)
  const [weather, setWeather] = useState<WeatherResponse | null>(null)
  const [air, setAir] = useState<AirResponse | null>(null)
  const [wErr, setWErr] = useState<string | null>(null)
  const [aErr, setAErr] = useState<string | null>(null)
  const [activity, setActivity] = useState<ActivityKey>('walking')
  const [rec, setRec] = useState<RecommendationResult | null>(null)
  const [recErr, setRecErr] = useState<string | null>(null)
  const [plans, setPlans] = useState<SavedPlan[] | null>(null)

  const loadConditions = useCallback(() => {
    setWeather(null)
    setAir(null)
    setWErr(null)
    setAErr(null)
    api.weather(home.lat, home.lon, 2).then(setWeather).catch((e) => setWErr(e.message))
    api.air(home.lat, home.lon, 2).then(setAir).catch((e) => setAErr(e.message))
  }, [home])

  useEffect(loadConditions, [loadConditions])

  useEffect(() => {
    setRec(null)
    setRecErr(null)
    api.recommend(upcomingRequest(activity, home)).then(setRec).catch((e) => setRecErr(e.message))
  }, [activity, home])

  useEffect(() => {
    api.plans().then((r) => setPlans(r.plans)).catch(() => setPlans([]))
  }, [])

  const chart = useMemo(() => {
    if (!weather) return []
    const aqBy = new Map((air?.model.hourly ?? []).map((r) => [r.time, r]))
    const nowLocal = localISODate() + 'T' + String(new Date().getHours()).padStart(2, '0')
    return weather.hourly
      .filter((r) => String(r.time) >= nowLocal)
      .slice(0, 24)
      .map((r) => ({
        t: String(r.time).slice(11, 16),
        temp: r.temperature_2m as number | null,
        pm25: aqBy.get(String(r.time))?.pm2_5 ?? null,
      }))
  }, [weather, air])

  const cur = weather?.current as Record<string, number | null> | null | undefined
  const upcomingPlans = (plans ?? []).filter((p) => p.slot.end >= localISODate() + 'T00:00').slice(0, 3)
  const station = air?.nearest_station

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="label">Dashboard</div>
          <h1 className="mt-1 flex items-center gap-2 text-3xl font-extrabold tracking-tight">
            <MapPin className="h-6 w-6 text-emerald-500" /> {home.name}
          </h1>
          <p className="mt-1 text-sm text-ink-500">Current conditions and your next good windows.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setEditing((e) => !e)}>{editing ? 'Cancel' : 'Change location'}</button>
          <button className="btn-ghost" onClick={loadConditions} aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button>
        </div>
      </div>

      {editing && (
        <div className="card mt-4 p-5 fade-up">
          <LocationPicker
            value={[]}
            max={1}
            onChange={(v) => {
              if (v[0]) {
                const p = { name: v[0].name, lat: v[0].lat, lon: v[0].lon }
                setHome(p)
                setHomeState(p)
                setEditing(false)
              }
            }}
          />
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {/* Weather */}
        <section className="card p-6">
          <div className="flex items-center justify-between">
            <div className="label">Weather now</div>
            <CloudSun className="h-5 w-5 text-sky-500" />
          </div>
          {wErr ? (
            <div className="mt-4"><ErrorState title="Weather unavailable" message={wErr} onRetry={loadConditions} /></div>
          ) : !weather ? (
            <Skeleton className="mt-4 h-40" />
          ) : (
            <>
              <div className="mt-3 flex items-end gap-3">
                <div className="text-5xl font-extrabold tracking-tight">{fmt(cur?.temperature_2m, 0, '°')}</div>
                <div className="pb-1.5 text-sm text-ink-500">
                  feels {fmt(cur?.apparent_temperature, 0, '°')} · {weatherCodeLabel(cur?.weather_code)}
                </div>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2">
                <Stat icon={Droplets} label="Humidity" value={fmt(cur?.relative_humidity_2m, 0, '%')} />
                <Stat icon={Wind} label="Wind" value={fmt(cur?.wind_speed_10m, 0, ' km/h')} />
                <Stat icon={Thermometer} label="Precip." value={fmt(cur?.precipitation, 1, ' mm')} />
              </div>
              <div className="mt-4 space-y-1">
                <SourceNote source={weather.source} />
                <p className="text-[11px] text-ink-400">Model value for {String(weather.current?.time ?? '').replace('T', ' ')} local time, not a ground observation.</p>
              </div>
            </>
          )}
        </section>

        {/* Air quality */}
        <section className="card p-6">
          <div className="flex items-center justify-between">
            <div className="label">Air quality</div>
            <Wind className="h-5 w-5 text-emerald-500" />
          </div>
          {aErr ? (
            <div className="mt-4"><ErrorState title="Air quality unavailable" message={aErr} onRetry={loadConditions} /></div>
          ) : !air ? (
            <Skeleton className="mt-4 h-40" />
          ) : (
            <>
              <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
                <div>
                  <div className="text-xs text-ink-400">PM2.5</div>
                  <div className="text-4xl font-extrabold tracking-tight">{fmt(air.model.current?.pm2_5, 0)}<span className="ml-1 text-sm font-semibold text-ink-400">µg/m³</span></div>
                </div>
                <div>
                  <div className="text-xs text-ink-400">PM10</div>
                  <div className="text-2xl font-bold">{fmt(air.model.current?.pm10, 0)}</div>
                </div>
                <div>
                  <div className="text-xs text-ink-400">US AQI (model)</div>
                  <div className="text-2xl font-bold">{fmt(air.model.current?.us_aqi, 0)}</div>
                </div>
              </div>
              <div className="mt-3">
                <AqiChip value={air.model.current_indicative_naqi} category={air.model.current_naqi_category} />
              </div>
              <div className="mt-4 rounded-2xl bg-ink-50 p-3 text-xs text-ink-600">
                <div className="flex items-center gap-1.5 font-semibold text-ink-800"><Radio className="h-3.5 w-3.5 text-sky-500" /> Nearest monitoring station</div>
                {station ? (
                  <div className="mt-1">
                    {station.name} · {station.distance_km?.toFixed(1)} km{station.coords_approximate ? ' (approx.)' : ''}
                    {station.has_reading ? (
                      <>
                        {' '}· CPCB value <b>{fmt(station.aqi)}</b> ({naqiCategory(station.aqi) ?? 'n/a'})
                        {station.observed_at && <> · observed {new Date(station.observed_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</>}
                      </>
                    ) : (
                      <div className="mt-1 text-ink-400">{air.stations_source.note ?? 'No live reading available.'}</div>
                    )}
                  </div>
                ) : (
                  <div className="mt-1 text-ink-400">None found.</div>
                )}
              </div>
              <div className="mt-3 space-y-1">
                <SourceNote source={air.model.source} />
                <p className="text-[11px] text-ink-400">CAMS model on a ~40 km grid; ground readings at a specific park may differ.</p>
              </div>
            </>
          )}
        </section>

        {/* Saved plans */}
        <section className="card flex flex-col p-6">
          <div className="flex items-center justify-between">
            <div className="label">Your upcoming plans</div>
            <CalendarCheck className="h-5 w-5 text-indigo-500" />
          </div>
          {plans === null ? (
            <Skeleton className="mt-4 h-40" />
          ) : upcomingPlans.length === 0 ? (
            <div className="mt-4 flex flex-1 flex-col items-start justify-center gap-3 text-sm text-ink-500">
              No upcoming plans yet.
              <Link to="/plan" className="btn-primary">Plan an activity</Link>
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {upcomingPlans.map((p) => {
                const A = activityMeta(p.activity)
                return (
                  <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-ink-50 p-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-emerald-600"><A.icon className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">{A.label} · {dayLabel(p.slot.start.slice(0, 10))} {p.slot.label}</div>
                      <div className="truncate text-xs text-ink-400">{p.location.name}</div>
                    </div>
                    <span className="text-sm font-extrabold">{Math.round(p.slot.score)}</span>
                  </div>
                )
              })}
              <Link to="/plans" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-sky-700">All plans <ArrowRight className="h-4 w-4" /></Link>
            </div>
          )}
        </section>
      </div>

      {/* Chart */}
      <section className="card mt-5 p-6">
        <SectionTitle eyebrow="Next 24 hours" title="Temperature and PM2.5 forecast" />
        {chart.length === 0 ? (
          <Skeleton className="h-64" />
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chart} margin={{ left: -10, right: -10, top: 8 }}>
                <defs>
                  <linearGradient id="pm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e8edf4" vertical={false} />
                <XAxis dataKey="t" tick={{ fontSize: 11, fill: '#8392a9' }} axisLine={false} tickLine={false} interval={2} />
                <YAxis yAxisId="t" tick={{ fontSize: 11, fill: '#8392a9' }} axisLine={false} tickLine={false} unit="°" />
                <YAxis yAxisId="p" orientation="right" tick={{ fontSize: 11, fill: '#8392a9' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 16, border: '1px solid #e8edf4', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area yAxisId="p" type="monotone" dataKey="pm25" name="PM2.5 µg/m³ (model)" stroke="#f59e0b" fill="url(#pm)" strokeWidth={2} />
                <Line yAxisId="t" type="monotone" dataKey="temp" name="Temperature °C" stroke="#0ea5e9" strokeWidth={3} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Upcoming windows */}
      <section className="mt-5">
        <SectionTitle
          eyebrow="Recommended"
          title={`Best 1-hour windows ${rec ? (dayLabel(rec.request.date) === 'Today' ? 'for the rest of today' : 'tomorrow') : 'coming up'}`}
          action={
            <select className="input w-auto py-2" value={activity} onChange={(e) => setActivity(e.target.value as ActivityKey)} aria-label="Activity">
              {ACTIVITIES.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
            </select>
          }
        />
        {recErr ? (
          <ErrorState message={recErr} />
        ) : !rec ? (
          <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {rec.top.map((s, i) => (
              <div key={s.id} className="card card-hover flex items-start gap-4 p-5">
                <ScoreRing score={s.score} size={64} stroke={6} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink-400">#{i + 1} · {dayLabel(s.start.slice(0, 10))}</div>
                  <div className="text-xl font-extrabold">{s.label}</div>
                  <div className="mt-1 text-xs text-ink-500">
                    {fmt(s.metrics.temperature, 0, '°C')} · PM2.5 {fmt(s.metrics.pm25, 0)} · rain {fmt(s.metrics.rain_probability, 0, '%')}
                  </div>
                  <div className="mt-2"><ConfidenceBadge level={s.confidence.level} score={s.confidence.score} /></div>
                </div>
              </div>
            ))}
          </div>
        )}
        {rec && (
          <button
            className="btn-dark mt-4"
            onClick={() => {
              const r = upcomingRequest(activity, home)
              saveRequest(r)
              nav('/results', { state: r })
            }}
          >
            See full comparison <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </section>
    </div>
  )
}

function Stat({ icon: Icon, label, value }: { icon: typeof Wind; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-ink-50 px-3 py-2">
      <div className="flex items-center gap-1 text-[11px] text-ink-400"><Icon className="h-3.5 w-3.5" /> {label}</div>
      <div className="text-sm font-bold">{value}</div>
    </div>
  )
}
