import type { MapPlace, Place, RecommendationRequest, RecommendationResult, SavedPlan, SourceMeta, Station } from './types'
import { getUserId } from './user'

const BASE = import.meta.env.VITE_API_BASE ?? ''

// Set by the auth provider when Cognito is configured; returns a Cognito ID token or null.
let tokenGetter: () => Promise<string | null> = async () => null
export function setTokenGetter(fn: () => Promise<string | null>) {
  tokenGetter = fn
}

export class ApiError extends Error {
  status: number
  detail: unknown
  constructor(status: number, message: string, detail?: unknown) {
    super(message)
    this.status = status
    this.detail = detail
  }
  get demoAvailable(): boolean {
    const d = this.detail as { demo_available?: boolean } | undefined
    return this.status === 502 || !!d?.demo_available
  }
}

function messageFrom(detail: unknown, fallback: string): string {
  if (!detail) return fallback
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => (d as { msg?: string }).msg ?? '').filter(Boolean).join('; ') || fallback
  const d = detail as { message?: string }
  return d.message ?? fallback
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  const token = await tokenGetter()
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': getUserId(),
        // Custom header: CloudFront forwards it to the API (it does not forward Authorization by default).
        ...(token ? { 'X-Id-Token': token } : {}),
        ...(init.headers ?? {}),
      },
    })
  } catch {
    throw new ApiError(0, 'Could not reach the PlayWindow server. Is the backend running?')
  }
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = body?.detail
    const fallback = res.status === 502 ? 'A data provider is temporarily unavailable.' : `Request failed (${res.status})`
    throw new ApiError(res.status, messageFrom(detail, fallback), detail)
  }
  return body as T
}

const q = (o: Record<string, string | number>) => new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)])).toString()

export interface WeatherResponse {
  source: SourceMeta
  current: Record<string, number | string | null> | null
  hourly: Record<string, number | string | null>[]
  daily: { date: string; sunrise: string; sunset: string }[]
}

export interface AirResponse {
  model: {
    source: SourceMeta
    current: { time: string; pm2_5: number | null; pm10: number | null; us_aqi: number | null } | null
    current_indicative_naqi: number | null
    current_naqi_category: string | null
    hourly: { time: string; pm2_5: number | null; pm10: number | null; us_aqi: number | null }[]
  }
  nearest_station: Station | null
  stations_live: boolean
  stations_source: SourceMeta
}

export interface Health {
  status: string
  runtime: { platform: 'aws-lambda' | 'local'; region: string | null }
  integrations: {
    bedrock: boolean
    bedrock_model: string | null
    cognito: boolean
    cpcb_live: boolean
    plans_backend: string
    s3_archive: boolean
  }
}

export const api = {
  health: () => request<Health>('/api/health'),
  weather: (lat: number, lon: number, days = 2) => request<WeatherResponse>(`/api/weather?${q({ lat, lon, days })}`),
  air: (lat: number, lon: number, days = 2) => request<AirResponse>(`/api/air-quality?${q({ lat, lon, days })}`),
  locations: (lat: number, lon: number, radius_m = 3000) =>
    request<{
      center: { lat: number; lon: number }
      in_ncr: boolean
      places: { source: SourceMeta; places: MapPlace[] }
      stations: { source: SourceMeta; live_readings: boolean; stations: Station[] }
    }>(`/api/locations?${q({ lat, lon, radius_m })}`),
  geocode: (query: string) => request<{ results: Place[] }>(`/api/geocode?${q({ q: query })}`),
  recommend: (body: RecommendationRequest) =>
    request<RecommendationResult>('/api/recommendations', { method: 'POST', body: JSON.stringify(body) }),
  explain: (recommendation: RecommendationResult, mode: 'auto' | 'ai' | 'deterministic' = 'auto') =>
    request<{ explanation: string; generator: string; model?: string; note?: string | null }>('/api/explanations', {
      method: 'POST',
      body: JSON.stringify({ recommendation, mode }),
    }),
  plans: () => request<{ plans: SavedPlan[]; backend: string }>('/api/plans'),
  savePlan: (plan: Omit<SavedPlan, 'id' | 'user_id' | 'created_at'>) =>
    request<SavedPlan>('/api/plans', { method: 'POST', body: JSON.stringify(plan) }),
  deletePlan: (id: string) => request<void>(`/api/plans/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}
