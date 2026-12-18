const KEY = 'pw:user-id'

/** Anonymous per-browser id used to scope saved plans until Cognito auth is enabled. */
export function getUserId(): string {
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = 'anon-' + crypto.randomUUID().replace(/-/g, '').slice(0, 20)
    localStorage.setItem(KEY, id)
  }
  return id
}

const HOME = 'pw:home'
export function getHome(): { name: string; lat: number; lon: number } {
  try {
    const v = JSON.parse(localStorage.getItem(HOME) ?? '')
    if (v && typeof v.lat === 'number') return v
  } catch {
    /* ignore */
  }
  return { name: 'Lodhi Colony, New Delhi', lat: 28.59, lon: 77.221 }
}
export function setHome(p: { name: string; lat: number; lon: number }) {
  localStorage.setItem(HOME, JSON.stringify(p))
}
