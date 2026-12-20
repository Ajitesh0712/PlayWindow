import { ArrowRight, BarChart3, Brain, CloudFog, CloudSun, Gauge, GitCompare, MapPinned, ShieldCheck, Snowflake, Sparkles, Sunrise, Wind } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ConfidenceBadge, ScoreRing } from '../components/ui'
import { ACTIVITIES } from '../lib/activities'

const STEPS = [
  { icon: Sparkles, title: 'Tell us the plan', text: 'Pick an activity, how long it takes, where you want to go and roughly when.' },
  { icon: CloudSun, title: 'We pull real data', text: 'Hourly weather forecasts and air-quality data for each location, with sources and timestamps.' },
  { icon: Gauge, title: 'Every window is scored', text: 'A transparent engine scores each candidate slot 0–100 using activity-specific weights.' },
  { icon: Brain, title: 'You see why', text: 'Ranked windows with plain-language reasons and an honest confidence rating.' },
]

const FEATURES = [
  { icon: GitCompare, title: 'Compare times and places', text: 'Line up to three locations and every overlapping time slot side by side.' },
  { icon: BarChart3, title: 'Explainable scores', text: 'See exactly how air, temperature, rain, humidity and wind add up for each slot.' },
  { icon: ShieldCheck, title: 'Honest about uncertainty', text: 'Confidence is scored separately: forecast horizon, missing data, and how far the nearest monitoring station is.' },
  { icon: MapPinned, title: 'Parks, grounds and stations', text: 'Explore nearby green spaces and monitoring stations on an OpenStreetMap map.' },
]

export default function Landing() {
  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section className="relative">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-br from-emerald-200/60 via-sky-200/50 to-indigo-100/40 blur-3xl" />
          <div className="absolute inset-0 bg-[radial-gradient(#0b1b3310_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" />
        </div>
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
          <div className="fade-up">
            <span className="chip bg-white/80 text-ink-700 ring-1 ring-ink-100">
              <Snowflake className="h-3.5 w-3.5 text-sky-500" /> Built for Delhi NCR’s winter: smog, fog and cold mornings
            </span>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] tracking-tight text-ink-950 sm:text-6xl">
              Your outdoor activity.
              <br />
              <span className="bg-gradient-to-r from-emerald-500 to-sky-500 bg-clip-text text-transparent">Perfectly timed.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-500">
              Discover better times and locations for outdoor activities using weather and air-quality intelligence.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/plan" className="btn-primary px-7 py-3.5 text-base">
                Start planning <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/dashboard" className="btn-ghost px-7 py-3.5 text-base">
                See today’s conditions
              </Link>
            </div>
            <p className="mt-6 text-xs text-ink-400">Free · Sign-up optional · Live Open-Meteo forecasts · Sources shown on every number</p>
          </div>

          {/* Example preview */}
          <div className="relative fade-up" style={{ animationDelay: '.1s' }}>
            <div className="card relative p-6 sm:p-7">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <div className="label">Illustrative example</div>
                  <div className="mt-1 font-bold text-ink-900">Running · 2 hours · Saturday morning</div>
                </div>
                <span className="chip bg-fuchsia-50 text-fuchsia-700 ring-1 ring-fuchsia-200">Sample values</span>
              </div>
              {[
                { rank: 1, slot: '10:00–12:00', place: 'Lodhi Garden', score: 78, why: 'Feels like 19°C and PM2.5 is lower than earlier windows as the morning haze lifts.', conf: 'High' as const },
                { rank: 2, slot: '09:00–11:00', place: 'Nehru Park', score: 71, why: 'Similar temperature, slightly higher particulate levels at the start.', conf: 'Medium' as const },
                { rank: 3, slot: '06:00–08:00', place: 'Lodhi Garden', score: 52, why: 'Cool and calm, but early-morning PM2.5 is at its daily peak.', conf: 'Medium' as const },
              ].map((r, i) => (
                <div key={r.rank} className={`flex items-start gap-4 rounded-2xl p-3.5 ${i === 0 ? 'bg-gradient-to-r from-emerald-50 to-sky-50' : ''}`}>
                  <ScoreRing score={r.score} size={60} stroke={6} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-ink-400">#{r.rank}</span>
                      <span className="font-bold text-ink-900">{r.slot}</span>
                      <span className="text-sm text-ink-500">· {r.place}</span>
                    </div>
                    <p className="mt-1 text-sm leading-snug text-ink-500">{r.why}</p>
                    <div className="mt-2">
                      <ConfidenceBadge level={r.conf} score={r.conf === 'High' ? 80 : 60} />
                    </div>
                  </div>
                </div>
              ))}
              <p className="mt-4 text-[11px] text-ink-400">Example layout with made-up values. Real plans use live forecasts.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Winter */}
      <section className="mx-auto max-w-7xl px-4 pb-4 sm:px-6">
        <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-ink-900 via-ink-800 to-sky-900 p-8 text-white sm:p-12">
          <div className="label text-sky-300">Why winter is hard</div>
          <h2 className="mt-2 max-w-3xl text-3xl font-extrabold tracking-tight">In Delhi’s winter, <span className="text-emerald-300">when</span> you go out matters as much as whether you go.</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              { icon: Wind, title: 'Smog builds overnight', text: 'Cold, still air traps pollution near the ground. Particulate levels often swing widely within a single day, so a few hours can make a real difference.' },
              { icon: CloudFog, title: 'Fog and cold mornings', text: 'Early hours can be foggy and feel near-freezing. PlayWindow flags low visibility and cold slots instead of hiding them in a number.' },
              { icon: Sunrise, title: 'Short days', text: 'With late sunrises and early sunsets, daylight is scarce. Cricket and football slots in the dark are marked down automatically.' },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-3xl bg-white/10 p-6 ring-1 ring-white/10">
                <Icon className="h-6 w-6 text-sky-300" />
                <h3 className="mt-4 font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-100/90">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-ink-100 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="label">How PlayWindow works</div>
          <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight">Not another AQI widget. A decision, with the reasoning shown.</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="relative rounded-3xl bg-ink-50 p-6">
                <div className="absolute right-5 top-5 text-5xl font-extrabold text-ink-100">{i + 1}</div>
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-emerald-600 shadow-sm">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-500">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Activities */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="label">Supported activities</div>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight">Each activity has its own scoring profile</h2>
        <p className="mt-3 max-w-2xl text-ink-500">
          Rain matters more for cricket than walking. Air quality matters more for running than yoga. The weights are tuned per activity and documented.
        </p>
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
          {ACTIVITIES.map(({ key, label, icon: Icon, blurb }) => (
            <Link key={key} to={`/plan?activity=${key}`} className="card card-hover group p-5 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-emerald-50 to-sky-50 text-emerald-600 transition group-hover:from-emerald-500 group-hover:to-sky-500 group-hover:text-white">
                <Icon className="h-6 w-6" />
              </span>
              <div className="mt-3 text-sm font-bold">{label}</div>
              <div className="mt-1 text-[11px] leading-snug text-ink-400">{blurb}</div>
            </Link>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="grid gap-5 md:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card flex gap-5 p-7">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ink-900 text-white">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-bold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{text}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-12 overflow-hidden rounded-[2rem] bg-ink-900 p-10 text-white sm:p-14">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight">Ready to find your window?</h2>
              <p className="mt-2 text-ink-300">It takes about 20 seconds.</p>
            </div>
            <Link to="/plan" className="btn-primary px-7 py-3.5 text-base">
              Find my best window <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
