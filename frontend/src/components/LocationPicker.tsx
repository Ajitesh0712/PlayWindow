import { Crosshair, Loader2, Map as MapIcon, MapPin, Plus, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Marker, Popup } from 'react-leaflet'
import { api } from '../lib/api'
import type { Place } from '../lib/types'
import { BaseMap, numberIcon } from './maps'

const COLORS = ['#10b981', '#0ea5e9', '#6366f1']
const NCR = { south: 28.2, west: 76.8, north: 28.95, east: 77.6 }
const inNcr = (lat: number, lon: number) => lat >= NCR.south && lat <= NCR.north && lon >= NCR.west && lon <= NCR.east

export const locationColor = (i: number) => COLORS[i % COLORS.length]

export default function LocationPicker({ value, onChange, max = 3 }: { value: Place[]; onChange: (v: Place[]) => void; max?: number }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const full = value.length >= max

  useEffect(() => {
    if (!open) return
    const t = setTimeout(async () => {
      setLoading(true)
      try {
        const r = await api.geocode(query)
        setResults(r.results)
      } catch {
        setResults([])
      } finally {
        setLoading(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [query, open])

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const add = (p: Place) => {
    setMsg(null)
    if (full) return setMsg(`You can compare up to ${max} locations.`)
    if (!inNcr(p.lat, p.lon)) return setMsg('PlayWindow currently supports Delhi NCR only.')
    if (value.some((v) => Math.abs(v.lat - p.lat) < 0.002 && Math.abs(v.lon - p.lon) < 0.002)) return setMsg('That location is already added.')
    onChange([...value, { ...p, id: `loc${Date.now().toString(36)}` }])
    setQuery('')
    setOpen(false)
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) return setMsg('Geolocation is not available in this browser.')
    setMsg('Locating…')
    navigator.geolocation.getCurrentPosition(
      (pos) => add({ name: 'My location', lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4) }),
      () => setMsg('Could not get your location. Search or pick on the map instead.'),
      { timeout: 8000 },
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1" ref={boxRef}>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            className="input pl-11"
            placeholder={full ? `Maximum ${max} locations added` : 'Search a locality, park or city in Delhi NCR…'}
            value={query}
            disabled={full}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value)
              setOpen(true)
            }}
          />
          {open && !full && (
            <div className="absolute z-30 mt-2 max-h-80 w-full overflow-auto rounded-2xl border border-ink-100 bg-white p-1.5 shadow-xl">
              {loading && (
                <div className="flex items-center gap-2 px-3 py-2 text-xs text-ink-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching…
                </div>
              )}
              {!loading && results.length === 0 && <div className="px-3 py-3 text-sm text-ink-500">No matches inside Delhi NCR.</div>}
              {results.map((r) => (
                <button
                  key={`${r.name}-${r.lat}-${r.lon}`}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-ink-50"
                  onClick={() => add(r)}
                >
                  <MapPin className="h-4 w-4 shrink-0 text-emerald-500" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink-900">{r.name}</span>
                    <span className="block truncate text-xs text-ink-400">{r.area}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" className={`btn-ghost ${showMap ? 'border-sky-300 text-sky-700' : ''}`} onClick={() => setShowMap((s) => !s)}>
          <MapIcon className="h-4 w-4" /> {showMap ? 'Hide map' : 'Pick on map'}
        </button>
        <button type="button" className="btn-ghost" onClick={useMyLocation} disabled={full}>
          <Crosshair className="h-4 w-4" /> Near me
        </button>
      </div>

      {msg && <p className="text-xs font-medium text-amber-700">{msg}</p>}

      {showMap && (
        <div className="fade-up">
          <BaseMap
            className="h-72"
            onClick={(lat, lon) => add({ name: `Map pin ${lat.toFixed(3)}, ${lon.toFixed(3)}`, lat: +lat.toFixed(4), lon: +lon.toFixed(4) })}
            fit={value.map((v) => [v.lat, v.lon])}
          >
            {value.map((v, i) => (
              <Marker key={v.id ?? i} position={[v.lat, v.lon]} icon={numberIcon(i + 1, locationColor(i))}>
                <Popup>{v.name}</Popup>
              </Marker>
            ))}
          </BaseMap>
          <p className="mt-1.5 text-xs text-ink-400">Click anywhere on the map to add that point.</p>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-3">
        {value.map((v, i) => (
          <div key={v.id ?? i} className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white px-3 py-2.5">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: locationColor(i) }}>
              {i + 1}
            </span>
            <input
              className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-ink-900 outline-none"
              value={v.name}
              aria-label={`Name for location ${i + 1}`}
              onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
            />
            <button
              type="button"
              className="rounded-full p-1 text-ink-400 hover:bg-ink-50 hover:text-rose-600"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              aria-label={`Remove ${v.name}`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        {Array.from({ length: max - value.length }).map((_, i) => (
          <div key={`empty-${i}`} className="flex items-center gap-2 rounded-2xl border border-dashed border-ink-100 px-3 py-2.5 text-xs text-ink-400">
            <Plus className="h-4 w-4" /> {value.length === 0 && i === 0 ? 'Add a location' : 'Optional: add one to compare'}
          </div>
        ))}
      </div>
    </div>
  )
}
