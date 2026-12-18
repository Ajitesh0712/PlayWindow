import type { SourceMeta } from './types'

export const fmt = (v: number | null | undefined, digits = 0, unit = '') =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : `${v.toFixed(digits)}${unit}`

export function scoreTone(score: number) {
  if (score >= 75) return { text: 'text-emerald-600', bg: 'bg-emerald-500', soft: 'bg-emerald-50 text-emerald-700', stroke: '#10b981', label: 'Great' }
  if (score >= 60) return { text: 'text-sky-600', bg: 'bg-sky-500', soft: 'bg-sky-50 text-sky-700', stroke: '#0ea5e9', label: 'Good' }
  if (score >= 45) return { text: 'text-amber-600', bg: 'bg-amber-500', soft: 'bg-amber-50 text-amber-700', stroke: '#f59e0b', label: 'Fair' }
  return { text: 'text-rose-600', bg: 'bg-rose-500', soft: 'bg-rose-50 text-rose-700', stroke: '#f43f5e', label: 'Poor' }
}

export function aqiTone(cat: string | null | undefined) {
  switch (cat) {
    case 'Good':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    case 'Satisfactory':
      return 'bg-lime-50 text-lime-700 ring-lime-200'
    case 'Moderate':
      return 'bg-amber-50 text-amber-700 ring-amber-200'
    case 'Poor':
      return 'bg-orange-50 text-orange-700 ring-orange-200'
    case 'Very Poor':
      return 'bg-rose-50 text-rose-700 ring-rose-200'
    case 'Severe':
      return 'bg-red-100 text-red-800 ring-red-300'
    default:
      return 'bg-ink-50 text-ink-500 ring-ink-100'
  }
}

/** Same breakpoints as the backend (CPCB NAQI), applied to a single reading. Indicative only. */
export function naqiCategory(v: number | null | undefined): string | null {
  if (v === null || v === undefined) return null
  if (v <= 50) return 'Good'
  if (v <= 100) return 'Satisfactory'
  if (v <= 200) return 'Moderate'
  if (v <= 300) return 'Poor'
  if (v <= 400) return 'Very Poor'
  return 'Severe'
}

export function ago(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return 'unknown'
  if (seconds < 60) return 'just now'
  const m = Math.round(seconds / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} h ago`
  return `${Math.round(h / 24)} d ago`
}

export function sourceFreshness(s?: SourceMeta | null): string {
  if (!s) return 'unknown'
  if (s.cache === 'demo') return 'demonstration data'
  const age = s.fetched_at ? Date.now() / 1000 - s.fetched_at : s.age_seconds
  const when = ago(age)
  if (s.cache === 'stale') return `stale cache · fetched ${when}`
  if (s.cache === 'cached') return `cached · fetched ${when}`
  return `live · fetched ${when}`
}

export const dayLabel = (iso: string) => {
  const d = new Date(iso + (iso.length === 10 ? 'T00:00' : ''))
  const today = new Date()
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - t0) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

export const fullDate = (iso: string) =>
  new Date(iso + (iso.length === 10 ? 'T00:00' : '')).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

export const timeOf = (iso: string) => iso.slice(11, 16)

export function localISODate(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const weatherCodeLabel = (code: number | null | undefined): string => {
  if (code === null || code === undefined) return '—'
  if (code === 0) return 'Clear'
  if (code <= 3) return code === 1 ? 'Mainly clear' : code === 2 ? 'Partly cloudy' : 'Overcast'
  if (code === 45 || code === 48) return 'Fog / haze'
  if (code >= 51 && code <= 57) return 'Drizzle'
  if (code >= 61 && code <= 67) return 'Rain'
  if (code >= 71 && code <= 77) return 'Snow'
  if (code >= 80 && code <= 82) return 'Rain showers'
  if (code >= 95) return 'Thunderstorm'
  return 'Mixed'
}
