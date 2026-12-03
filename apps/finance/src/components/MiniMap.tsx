import { useEffect, useRef } from 'react'
import { PlaceCoord } from '../types'

interface Props {
  departure?: PlaceCoord
  destination?: PlaceCoord
  routePath?: number[]
}

const ROUTE_PADDING_PX = 50

export default function MiniMap({ departure, destination, routePath }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<kakao.maps.Map | null>(null)
  const markersRef = useRef<kakao.maps.Marker[]>([])
  const polylineRef = useRef<kakao.maps.Polyline | null>(null)

  // The map is created once with whatever point is known first; later coordinate
  // changes only move markers and bounds in the effect below.
  useEffect(() => {
    if (!containerRef.current || !window.kakao?.maps) return

    const center = departure
      ? new kakao.maps.LatLng(departure.lat, departure.lng)
      : destination
        ? new kakao.maps.LatLng(destination.lat, destination.lng)
        : new kakao.maps.LatLng(37.5665, 126.978)

    mapRef.current = new kakao.maps.Map(containerRef.current, {
      center,
      level: 7
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markersRef.current.forEach((m) => m.setMap(null))
    markersRef.current = []

    if (polylineRef.current) {
      polylineRef.current.setMap(null)
      polylineRef.current = null
    }

    const points: kakao.maps.LatLng[] = []

    if (departure) {
      const pos = new kakao.maps.LatLng(departure.lat, departure.lng)
      points.push(pos)
      const marker = new kakao.maps.Marker({ position: pos, map })
      markersRef.current.push(marker)
    }

    if (destination) {
      const pos = new kakao.maps.LatLng(destination.lat, destination.lng)
      points.push(pos)
      const marker = new kakao.maps.Marker({ position: pos, map })
      markersRef.current.push(marker)
    }

    if (routePath && routePath.length >= 4) {
      const path: kakao.maps.LatLng[] = []
      for (let i = 0; i < routePath.length; i += 2) {
        // routePath is flattened [lng, lat, lng, lat, ...]
        path.push(new kakao.maps.LatLng(routePath[i + 1], routePath[i]))
      }
      const routeColor =
        getComputedStyle(document.documentElement).getPropertyValue('--finance-accent').trim() ||
        'rgb(0, 127, 168)'
      polylineRef.current = new kakao.maps.Polyline({
        map,
        path,
        strokeWeight: 4,
        strokeColor: routeColor,
        strokeOpacity: 0.8,
        strokeStyle: 'solid'
      })

      const bounds = new kakao.maps.LatLngBounds()
      path.forEach((p) => bounds.extend(p))
      map.setBounds(bounds, ROUTE_PADDING_PX, ROUTE_PADDING_PX, ROUTE_PADDING_PX, ROUTE_PADDING_PX)
    } else if (points.length === 2) {
      const bounds = new kakao.maps.LatLngBounds()
      points.forEach((p) => bounds.extend(p))
      map.setBounds(bounds, ROUTE_PADDING_PX, ROUTE_PADDING_PX, ROUTE_PADDING_PX, ROUTE_PADDING_PX)
    } else if (points.length === 1) {
      map.setCenter(points[0])
      map.setLevel(5)
    }
  }, [departure, destination, routePath])

  return (
    <div
      ref={containerRef}
      className="h-[180px] w-full overflow-hidden rounded-lg border border-finance-border"
    />
  )
}
