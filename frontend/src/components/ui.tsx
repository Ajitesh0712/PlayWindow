import { AlertTriangle, Database, FlaskConical, Info, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { aqiTone, scoreTone, sourceFreshness } from '../lib/format'
import type { SourceMeta } from '../lib/types'

export function ScoreRing({ score, size = 72, stroke = 7 }: { score: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const tone = scoreTone(score)
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-label={`Suitability ${Math.round(score)} out of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e8edf4" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tone.stroke}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(100, score)) / 100)}
          style={{ transition: 'stroke-dashoffset .8s ease' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center leading-none">
          <div className={`font-extrabold ${size >= 80 ? 'text-2xl' : 'text-lg'} text-ink-900`}>{Math.round(score)}</div>
          <div className="mt-0.5 text-[10px] font-semibold text-ink-400">/100</div>
        </div>
      </div>
    </div>
  )
}

export function ConfidenceBadge({ level, score }: { level: 'High' | 'Medium' | 'Low'; score: number }) {
  const cls =
    level === 'High'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : level === 'Medium'
        ? 'bg-sky-50 text-sky-700 ring-sky-200'
        : 'bg-amber-50 text-amber-700 ring-amber-200'
  const bars = level === 'High' ? 3 : level === 'Medium' ? 2 : 1
  return (
    <span className={`chip ring-1 ${cls}`} title={`Data confidence ${score}/100`}>
      <span className="flex items-end gap-0.5">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`w-1 rounded-sm ${i <= bars ? 'bg-current' : 'bg-current/25'}`} style={{ height: 4 + i * 3 }} />
        ))}
      </span>
      {level} confidence
    </span>
  )
}

export function AqiChip({ category, value, label = 'Indicative AQI' }: { category: string | null; value: number | null; label?: string }) {
  return (
    <span className={`chip ring-1 ${aqiTone(category)}`} title={`${label} (CPCB NAQI breakpoints applied to PM values)`}>
      {label} {value ?? '—'} · {category ?? 'n/a'}
    </span>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-ink-500">
      <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
      {label}
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-ink-100/70 ${className}`} />
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  extra,
}: {
  title?: string
  message: string
  onRetry?: () => void
  extra?: ReactNode
}) {
  return (
    <div className="card flex flex-col items-start gap-3 border-rose-100 bg-rose-50/40 p-6">
      <div className="flex items-center gap-2 font-semibold text-rose-700">
        <AlertTriangle className="h-5 w-5" />
        {title}
      </div>
      <p className="text-sm text-ink-700">{message}</p>
      <div className="flex flex-wrap gap-2">
        {onRetry && (
          <button className="btn-ghost" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" /> Try again
          </button>
        )}
        {extra}
      </div>
    </div>
  )
}

export function SourceNote({ source, label }: { source?: SourceMeta | null; label?: string }) {
  if (!source) return null
  const kindLabel: Record<string, string> = {
    forecast: 'Forecast',
    model_forecast: 'Model forecast',
    observation: 'Observation',
    demo: 'Demo data',
    curated_fallback: 'Curated fallback',
    reference: 'Reference list',
    map_data: 'Map data',
  }
  const isDemo = source.kind === 'demo'
  const stale = source.cache === 'stale'
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
      {label && <span className="font-semibold text-ink-700">{label}:</span>}
      <span
        className={`chip ring-1 ${
          isDemo
            ? 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200'
            : source.kind === 'observation'
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
              : 'bg-ink-50 text-ink-700 ring-ink-100'
        }`}
      >
        {isDemo ? <FlaskConical className="h-3 w-3" /> : source.kind === 'observation' ? <ShieldCheck className="h-3 w-3" /> : <Database className="h-3 w-3" />}
        {kindLabel[source.kind] ?? source.kind}
      </span>
      <span>{source.name}</span>
      {source.cache && <span className={stale ? 'font-semibold text-amber-600' : ''}>· {sourceFreshness(source)}</span>}
    </div>
  )
}

export function DemoBanner() {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-fuchsia-200 bg-fuchsia-50 px-4 py-3 text-sm text-fuchsia-800">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        <b>Demonstration data.</b> The live weather/air-quality services could not be reached, so these results use synthetic values. They do
        not describe real conditions. Confidence is capped at 20.
      </p>
    </div>
  )
}

export function InfoTip({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-2xl bg-sky-50/70 px-4 py-3 text-xs leading-relaxed text-sky-900">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
      <div>{children}</div>
    </div>
  )
}

export function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="label mb-1">{eyebrow}</div>}
        <h2 className="text-xl font-bold tracking-tight text-ink-900">{title}</h2>
      </div>
      {action}
    </div>
  )
}
