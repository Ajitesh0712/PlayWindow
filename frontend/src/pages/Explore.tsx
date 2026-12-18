import { Dumbbell, Loader2, MapPin, Radio, Search, Sparkles, Trees, Trophy } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Circle, Marker, Popup } from 'react-leaflet'
import { useNavigate } from 'react-router-dom'
import { BaseMap, dotIcon, stationIcon } from '../components/maps'
import { ErrorState, InfoTip, SourceNote } from '../components/ui'
import { api } from '../lib/api'
import { fmt, naqiCategory } from '../lib/format'
import { setPrefill } from '../lib/session'
import type { MapPlace, Place, SourceMeta, Station } from '../lib/types'
import { getHome } from '../lib/user'

const KIND = {
  park: { label: 'Parks', color: '#10b981', icon: Trees, glyph: '❦' },
  sports: { label: 'Sports grounds', color: '#f59e0b', icon: Trophy, glyph: '◆' },
  gym: { label: 'Outdoor gyms', color: '#6366f1', icon: Dumbbell, glyph: '●' },
} as const

export default function Explore() {
  const nav = useNavigate()
  const home = getHome()
  const [center, setCenter] = useState<{ lat: number; lon: number; name: string }>({ lat: home.lat, lon: home.lon, name: home.name })
  const [radius, setRadius] = useState(3000)
  const [places, setPlaces] = useState<MapPlace[]>([])
  const [placesSrc, setPlacesSrc] = useState<SourceMeta | null>(null)
  const [stations, setStations] = useState<Station[]>([])
  const [stationsSrc, setStationsSrc] = useState<SourceMeta | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [layers, setLayers] = useState({ park: true, sports: true, gym: true, stations: true })
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await api.locations(center.lat, center.lon, radius)
      setPlaces(r.places.places)
      setPlacesSrc(r.places.source)
      setStations(r.stations.stations)
      setStationsSrc(r.stations.source)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [center, radius])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!query.trim()) return setResults([])
    const t = setTimeout(() => api.geocode(query).then((r) => setResults(r.results)).catch(() => setResults([])), 250)
    return () => clearTimeout(t)
  }, [query])

  const visible = useMemo(() => places.filter((p) => layers[p.kind]), [places, layers])
  const nearbyStations = stations.filter((s) => (s.distance_km ?? 0) <= 25)

  const planHere = (p: { name: string; lat: number; lon: number }) => {
    setPrefill({ name: p.name, lat: p.lat, lon: p.lon })
    nav('/plan')
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="label">Explore locations</div>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Parks, grounds and monitoring stations</h1>
      <p className="mt-1 text-sm text-ink-500">Click anywhere on the map to explore around that point. Stations are shown separately from parks.</p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-4">
          <div className="card p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input className="input pl-11" placeholder="Search an area in Delhi NCR" value={query} onChange={(e) => setQuery(e.target.value)} />
              {results.length > 0 && (
                <div className="absolute z-30 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-ink-100 bg-white p-1.5 shadow-xl">
                  {results.map((r) => (
                    <button
                      key={`${r.name}${r.lat}`}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-ink-50"
                      onClick={() => {
                        setCenter({ lat: r.lat, lon: r.lon, name: r.name })
                        setQuery('')
                        setResults([])
                      }}
                    >
                      <MapPin className="h-4 w-4 text-emerald-500" />
                      <span className="font-semibold">{r.name}</span>
                      <span className="truncate text-xs text-ink-400">{r.area}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-4">
              <div className="flex justify-between text-xs font-semibold text-ink-500">
                <span>Search radius</span>
                <span>{(radius / 1000).toFixed(1)} km</span>
              </div>
              <input type="range" min={1000} max={8000} step={500} value={radius} onChange={(e) => setRadius(+e.target.value)} className="mt-2 w-full accent-emerald-500" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {(Object.keys(KIND) as (keyof typeof KIND)[]).map((k) => {
                const K = KIND[k]
                const count = places.filter((p) => p.kind === k).length
                return (
                  <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${layers[k] ? 'border-ink-200 bg-white' : 'border-ink-100 bg-ink-50 text-ink-400'}`}>
                    <input type="checkbox" className="hidden" checked={layers[k]} onChange={() => setLayers((l) => ({ ...l, [k]: !l[k] }))} />
                    <span className="h-3 w-3 rounded" style={{ background: layers[k] ? K.color : '#cbd5e1' }} /> {K.label} ({count})
                  </label>
                )
              })}
              <label className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${layers.stations ? 'border-ink-200 bg-white' : 'border-ink-100 bg-ink-50 text-ink-400'}`}>
                <input type="checkbox" className="hidden" checked={layers.stations} onChange={() => setLayers((l) => ({ ...l, stations: !l.stations }))} />
                <span className="h-3 w-3 rounded-full border-2 border-sky-500" /> AQ stations ({nearbyStations.length})
              </label>
            </div>
          </div>

          <div className="card max-h-[520px] overflow-auto p-2">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-white px-3 py-2">
              <span className="text-sm font-bold">Near {center.name}</span>
              {loading && <Loader2 className="h-4 w-4 animate-spin text-sky-500" />}
            </div>
            {visible.length === 0 && !loading && <p className="px-3 py-4 text-sm text-ink-500">No places found in this radius. Try widening it.</p>}
            {visible.slice(0, 60).map((p) => {
              const K = KIND[p.kind]
              return (
                <div key={p.id} className="group flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-ink-50">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-white" style={{ background: K.color }}>
                    <K.icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{p.name}</div>
                    <div className="text-xs text-ink-400">{p.distance_km.toFixed(1)} km{p.sport ? ` · ${p.sport.replace(/_/g, ' ')}` : ''}</div>
                  </div>
                  <button className="rounded-full px-3 py-1 text-xs font-semibold text-sky-700 opacity-0 transition group-hover:opacity-100 hover:bg-sky-50 max-lg:opacity-100" onClick={() => planHere(p)}>
                    Plan
                  </button>
                </div>
              )
            })}
          </div>
        </aside>

        <div className="space-y-3">
          {error && <ErrorState message={error} onRetry={load} />}
          <BaseMap
            className="h-[640px]"
            center={[center.lat, center.lon]}
            zoom={13}
            fit={[[center.lat, center.lon]]}
            onClick={(lat, lon) => setCenter({ lat, lon, name: `${lat.toFixed(3)}, ${lon.toFixed(3)}` })}
          >
            <Circle center={[center.lat, center.lon]} radius={radius} pathOptions={{ color: '#10b981', weight: 1.5, fillOpacity: 0.05, dashArray: '6 6' }} />
            {visible.map((p) => (
              <Marker key={p.id} position={[p.lat, p.lon]} icon={dotIcon(KIND[p.kind].color, KIND[p.kind].glyph)}>
                <Popup>
                  <div className="space-y-1">
                    <div className="font-bold">{p.name}</div>
                    <div className="text-xs text-ink-500">{KIND[p.kind].label.replace(/s$/, '')} · {p.distance_km.toFixed(1)} km from centre</div>
                    <div className="text-[11px] text-ink-400">No air reading is assigned to this place. Plan here to see forecast-based scores.</div>
                    <button className="btn-primary mt-1 px-3 py-1.5 text-xs" onClick={() => planHere(p)}>
                      <Sparkles className="h-3 w-3" /> Plan here
                    </button>
                  </div>
                </Popup>
              </Marker>
            ))}
            {layers.stations &&
              nearbyStations.map((s) => (
                <Marker key={s.id} position={[s.lat, s.lon]} icon={stationIcon(s.has_reading)}>
                  <Popup>
                    <div className="space-y-1">
                      <div className="flex items-center gap-1 font-bold"><Radio className="h-3.5 w-3.5 text-sky-500" /> {s.name}</div>
                      <div className="text-xs text-ink-500">
                        Air-quality monitoring station{s.operator ? ` · ${s.operator}` : ''}{s.distance_km !== undefined ? ` · ${s.distance_km.toFixed(1)} km` : ''}
                      </div>
                      {s.has_reading ? (
                        <div className="text-xs">
                          CPCB value <b>{fmt(s.aqi)}</b> ({naqiCategory(s.aqi) ?? 'n/a'}) · PM2.5 {fmt(s.pm25)} · PM10 {fmt(s.pm10)}
                          {s.observed_at && <div className="text-ink-400">Observed {new Date(s.observed_at).toLocaleString('en-IN')}</div>}
                        </div>
                      ) : (
                        <div className="text-[11px] text-ink-400">No live reading (CPCB feed not configured). Position approximate.</div>
                      )}
                    </div>
                  </Popup>
                </Marker>
              ))}
          </BaseMap>
          <div className="card space-y-2 p-4">
            <SourceNote source={placesSrc} label="Places" />
            {placesSrc?.note && <p className="text-xs text-amber-700">{placesSrc.note}</p>}
            <SourceNote source={stationsSrc} label="Stations" />
            {stationsSrc?.note && <p className="text-xs text-ink-400">{stationsSrc.note}</p>}
          </div>
          <InfoTip>
            A station’s reading describes the air at that station. PlayWindow does not copy it onto nearby parks. Recommendations use the
            hourly air-quality forecast for the chosen point and report the distance to the nearest station so you can judge how representative it is.
          </InfoTip>
        </div>
      </div>
    </div>
  )
}
