import { Check, CloudRain, Droplets, Eye, Radio, Thermometer, Wind } from 'lucide-react'
import { aqiTone, fmt, scoreTone } from '../lib/format'
import type { Slot } from '../lib/types'

export function MetricGrid({ slot, compact = false }: { slot: Slot; compact?: boolean }) {
  const m = slot.metrics
  const items = [
    { icon: Thermometer, label: 'Temp', value: fmt(m.temperature, 0, '°C'), sub: m.feels_like !== null ? `feels ${fmt(m.feels_like, 0, '°')}` : 'feels-like n/a' },
    { icon: Droplets, label: 'Humidity', value: fmt(m.humidity, 0, '%') },
    { icon: Wind, label: 'Wind', value: fmt(m.wind_speed, 0, ' km/h'), sub: m.wind_gust !== null ? `gusts ${fmt(m.wind_gust, 0)}` : undefined },
    { icon: CloudRain, label: 'Rain chance', value: fmt(m.rain_probability, 0, '%') },
    { icon: Eye, label: 'Visibility', value: m.visibility_m === null ? 'n/a' : fmt(m.visibility_m / 1000, 1, ' km') },
  ]
  return (
    <div className={`grid gap-2 ${compact ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
      <div className={`col-span-full flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2 ring-1 ${aqiTone(m.naqi_category)}`}>
        <span className="text-xs font-semibold">PM2.5 {fmt(m.pm25, 0)} · PM10 {fmt(m.pm10, 0)} µg/m³</span>
        <span className="text-xs opacity-80">
          · Indicative index {fmt(m.naqi_indicative)} ({m.naqi_category ?? 'n/a'})
          {m.us_aqi_model !== null && ` · US AQI (model) ${m.us_aqi_model}`}
        </span>
      </div>
      {items.map(({ icon: Icon, label, value, sub }) => (
        <div key={label} className="rounded-2xl bg-ink-50 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-400">
            <Icon className="h-3.5 w-3.5" /> {label}
          </div>
          <div className="mt-0.5 text-sm font-bold text-ink-900">{value}</div>
          {sub && <div className="text-[11px] text-ink-400">{sub}</div>}
        </div>
      ))}
    </div>
  )
}

export function ComponentBars({ slot }: { slot: Slot }) {
  const order = ['air', 'temperature', 'rain', 'humidity', 'wind', 'visibility']
  return (
    <div className="space-y-2">
      {order
        .map((k) => [k, slot.components[k]] as const)
        .filter(([, c]) => c && c.weight > 0)
        .map(([k, c]) => {
          const tone = c.score !== null ? scoreTone(c.score) : null
          return (
            <div key={k} className="grid grid-cols-[92px_1fr_70px] items-center gap-3 text-xs">
              <span className="font-medium text-ink-600">{c.label}</span>
              <div className="h-2 overflow-hidden rounded-full bg-ink-100">
                {c.score !== null && <div className={`h-full rounded-full ${tone!.bg}`} style={{ width: `${c.score}%` }} />}
              </div>
              <span className="text-right tabular-nums text-ink-500">
                {c.score === null ? <span className="text-amber-600">missing</span> : `${Math.round(c.score)} × ${Math.round(c.effective_weight * 100)}%`}
              </span>
            </div>
          )
        })}
    </div>
  )
}

export function StationLine({ slot }: { slot: Slot }) {
  const s = slot.station
  if (!s) return <p className="text-xs text-ink-400">No monitoring station information.</p>
  return (
    <div className="flex items-start gap-2 text-xs text-ink-500">
      <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
      <span>
        Nearest monitoring station: <b className="text-ink-700">{s.name}</b>, {s.distance_km.toFixed(1)} km away
        {s.coords_approximate && ' (approx. position)'}.{' '}
        {s.has_reading ? (
          <>
            Latest CPCB value {fmt(s.aqi)}
            {s.observed_at && ` at ${new Date(s.observed_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}`}. Station
            readings are shown for context only and are not copied onto this location.
          </>
        ) : (
          'No live station reading available; air quality for this slot comes from the CAMS model forecast.'
        )}
      </span>
    </div>
  )
}

export function ConfidenceFactors({ slot }: { slot: Slot }) {
  return (
    <ul className="space-y-1 text-xs text-ink-500">
      {slot.confidence.factors.length === 0 && (
        <li className="flex items-center gap-1.5">
          <Check className="h-3.5 w-3.5 text-emerald-500" /> No confidence deductions.
        </li>
      )}
      {slot.confidence.factors.map((f) => (
        <li key={f.label} className="flex justify-between gap-3">
          <span>{f.label}</span>
          <span className="tabular-nums font-semibold text-amber-600">{f.impact}</span>
        </li>
      ))}
    </ul>
  )
}
