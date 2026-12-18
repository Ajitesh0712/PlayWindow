import type { Place, RecommendationRequest } from './types'

const REQ = 'pw:last-request'
const PREFILL = 'pw:prefill-location'

export function saveRequest(r: RecommendationRequest) {
  sessionStorage.setItem(REQ, JSON.stringify(r))
}
export function loadRequest(): RecommendationRequest | null {
  try {
    return JSON.parse(sessionStorage.getItem(REQ) ?? 'null')
  } catch {
    return null
  }
}
export function setPrefill(p: Place) {
  sessionStorage.setItem(PREFILL, JSON.stringify(p))
}
export function takePrefill(): Place | null {
  const v = sessionStorage.getItem(PREFILL)
  sessionStorage.removeItem(PREFILL)
  try {
    return v ? JSON.parse(v) : null
  } catch {
    return null
  }
}
