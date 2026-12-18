import { Bike, Dumbbell, Flower2, Footprints, PersonStanding, Trophy, Volleyball } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ActivityKey } from './types'

export const ACTIVITIES: { key: ActivityKey; label: string; icon: LucideIcon; blurb: string }[] = [
  { key: 'cricket', label: 'Cricket', icon: Trophy, blurb: 'Rain-sensitive, needs daylight' },
  { key: 'running', label: 'Running', icon: PersonStanding, blurb: 'Air quality weighs most' },
  { key: 'walking', label: 'Walking', icon: Footprints, blurb: 'Tolerant of light drizzle' },
  { key: 'cycling', label: 'Cycling', icon: Bike, blurb: 'Wind and visibility matter' },
  { key: 'football', label: 'Football', icon: Volleyball, blurb: 'High intensity, needs daylight' },
  { key: 'outdoor_gym', label: 'Outdoor gym', icon: Dumbbell, blurb: 'Dry equipment preferred' },
  { key: 'yoga', label: 'Yoga', icon: Flower2, blurb: 'Calm, mild conditions' },
]

export const activityMeta = (k: string) => ACTIVITIES.find((a) => a.key === k) ?? ACTIVITIES[1]

export const PRESETS = [
  { key: 'morning', label: 'Morning', range: '6 AM – 12 PM', start: 6, end: 12 },
  { key: 'afternoon', label: 'Afternoon', range: '12 – 5 PM', start: 12, end: 17 },
  { key: 'evening', label: 'Evening', range: '5 – 9 PM', start: 17, end: 21 },
] as const
