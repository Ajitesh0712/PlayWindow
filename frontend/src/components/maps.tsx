import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'

export const NCR_CENTER: [number, number] = [28.6139, 77.209]

export function numberIcon(n: number | string, color = '#0b1b33') {
  return L.divIcon({
    className: '',
    html: `<div style="background:${color};color:#fff;width:30px;height:30px;border-radius:999px;display:grid;place-items:center;font:700 13px 'Plus Jakarta Sans',sans-serif;border:3px solid #fff;box-shadow:0 6px 16px -4px rgba(11,27,51,.45)">${n}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  })
}

export function dotIcon(color: string, glyph = '') {
  return L.divIcon({
    className: '',
    html: `<div style="background:${color};width:22px;height:22px;border-radius:8px;display:grid;place-items:center;color:#fff;font:700 11px sans-serif;border:2px solid #fff;box-shadow:0 4px 10px -2px rgba(11,27,51,.4)">${glyph}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -10],
  })
}

export function stationIcon(live: boolean) {
  return L.divIcon({
    className: '',
    html: `<div style="width:22px;height:22px;border-radius:999px;background:${live ? '#0ea5e9' : '#fff'};border:3px solid #0ea5e9;box-shadow:0 0 0 4px rgba(14,165,233,.18)"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -10],
  })
}

function ClickHandler({ onClick }: { onClick: (lat: number, lon: number) => void }) {
  useMapEvents({ click: (e) => onClick(e.latlng.lat, e.latlng.lng) })
  return null
}

function FitTo({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join('|')
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 12))
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 13 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return null
}

export function BaseMap({
  center = NCR_CENTER,
  zoom = 11,
  onClick,
  fit,
  children,
  className = 'h-80',
}: {
  center?: [number, number]
  zoom?: number
  onClick?: (lat: number, lon: number) => void
  fit?: [number, number][]
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={`overflow-hidden rounded-3xl border border-ink-100 ${className}`}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {onClick && <ClickHandler onClick={onClick} />}
        {fit && fit.length > 0 && <FitTo points={fit} />}
        {children}
      </MapContainer>
    </div>
  )
}
