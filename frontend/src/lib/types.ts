export type ActivityKey = 'cricket' | 'running' | 'walking' | 'cycling' | 'football' | 'outdoor_gym' | 'yoga'
export type TimePreset = 'morning' | 'afternoon' | 'evening' | 'custom'

export interface Place {
  id?: string
  name: string
  lat: number
  lon: number
  area?: string
  source?: string
}

export interface SourceMeta {
  name: string
  kind: string
  url?: string
  description?: string
  note?: string
  cache?: 'live' | 'cached' | 'stale' | 'demo'
  fetched_at?: number | null
  age_seconds?: number | null
  resolution_km?: number
}

export interface RecommendationRequest {
  activity: ActivityKey
  duration_hours: 1 | 2 | 3
  date: string
  time_window: { preset: TimePreset; start_hour?: number; end_hour?: number }
  locations: Place[]
  demo?: boolean
}

export interface Component {
  label: string
  score: number | null
  weight: number
  effective_weight: number
  contribution: number
  available: boolean
  detail: Record<string, unknown>
}

export interface StationRef {
  name: string
  distance_km: number
  has_reading: boolean
  aqi: number | null
  pm25: number | null
  pm10: number | null
  observed_at: string | null
  coords_approximate: boolean
}

export interface Slot {
  id: string
  rank: number
  location_id: string
  location_name: string
  lat: number
  lon: number
  start: string
  end: string
  label: string
  score: number
  components: Record<string, Component>
  metrics: {
    temperature: number | null
    feels_like: number | null
    humidity: number | null
    wind_speed: number | null
    wind_gust: number | null
    rain_probability: number | null
    precipitation_mm: number | null
    visibility_m: number | null
    uv_index: number | null
    pm25: number | null
    pm10: number | null
    us_aqi_model: number | null
    naqi_indicative: number | null
    naqi_category: string | null
  }
  missing: string[]
  daylight: boolean
  flags: string[]
  hours_ahead: number
  confidence: { score: number; level: 'High' | 'Medium' | 'Low'; factors: { label: string; impact: number }[] }
  station: StationRef | null
  explanation: string
}

export interface LocationResult {
  id: string
  name: string
  lat: number
  lon: number
  best_slot_id: string | null
  best_score: number | null
  average_score: number | null
  slot_count: number
  station: StationRef | null
}

export interface RecommendationResult {
  request: {
    activity: ActivityKey
    activity_label: string
    duration_hours: number
    date: string
    time_window: { preset: TimePreset; start_hour: number; end_hour: number }
    demo: boolean
  }
  generated_at: string
  timezone: string
  profile: { weights: Record<string, number>; temp_ideal: [number, number]; notes: string[]; needs_daylight: boolean; intensity: string }
  top: Slot[]
  slots: Slot[]
  locations: LocationResult[]
  sources: { weather?: SourceMeta; air_quality?: SourceMeta }
  stations_live: boolean
  stations_note?: string | null
  errors: { location_id: string; location_name: string; error: string }[]
  disclaimer: string
  summary: string
}

export interface SavedPlan {
  id: string
  user_id: string
  created_at: string
  activity: ActivityKey
  activity_label?: string
  duration_hours: number
  location: Place
  slot: Slot
  note?: string | null
  demo?: boolean
}

export interface Station {
  id: string
  name: string
  operator?: string
  city?: string
  lat: number
  lon: number
  distance_km?: number
  has_reading: boolean
  coords_approximate: boolean
  aqi: number | null
  pm25: number | null
  pm10: number | null
  observed_at: string | null
}

export interface MapPlace {
  id: string
  name: string
  kind: 'park' | 'sports' | 'gym'
  sport?: string | null
  lat: number
  lon: number
  distance_km: number
}
