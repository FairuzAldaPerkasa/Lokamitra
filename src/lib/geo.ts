import type { RoutePreview } from "@/types/merchant";

export interface LatLng {
  latitude: number;
  longitude: number;
}

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function calculateDistanceKm(from: LatLng, to: LatLng): number {
  const earthRadiusKm = 6371;
  const dLat = ((to.latitude - from.latitude) * Math.PI) / 180;
  const dLng = ((to.longitude - from.longitude) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((from.latitude * Math.PI) / 180) *
      Math.cos((to.latitude * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function formatCoordinate(value: number): string {
  return value.toFixed(6);
}

export function buildGoogleMapsUrl(
  destination: LatLng,
  origin?: LatLng | null
): string {
  const dest = `${destination.latitude},${destination.longitude}`;
  if (origin) {
    const orig = `${origin.latitude},${origin.longitude}`;
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(orig)}&destination=${encodeURIComponent(dest)}&travelmode=driving`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=driving`;
}

export function buildWazeUrl(destination: LatLng): string {
  return `https://waze.com/ul?ll=${destination.latitude}%2C${destination.longitude}&navigate=yes`;
}

export function buildAppleMapsUrl(
  destination: LatLng,
  origin?: LatLng | null
): string {
  const dest = `${destination.latitude},${destination.longitude}`;
  if (origin) {
    const orig = `${origin.latitude},${origin.longitude}`;
    return `https://maps.apple.com/?saddr=${encodeURIComponent(orig)}&daddr=${encodeURIComponent(dest)}&dirflg=d`;
  }
  return `https://maps.apple.com/?daddr=${encodeURIComponent(dest)}&dirflg=d`;
}

export async function fetchRoutePreview(
  merchantId: string,
  origin: LatLng,
  destination: LatLng
): Promise<RoutePreview> {
  const fallbackDistance = calculateDistanceKm(origin, destination);
  const fallbackRoute: RoutePreview = {
    merchantId,
    distanceKm: fallbackDistance,
    durationMin: null,
    isRoadRoute: false,
    coordinates: [
      [origin.longitude, origin.latitude],
      [destination.longitude, destination.latitude],
    ],
  };

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=full&geometries=geojson`;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) {
      return fallbackRoute;
    }
    const data = await response.json();
    const firstRoute = data?.routes?.[0];
    const coords = firstRoute?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) {
      return fallbackRoute;
    }
    return {
      merchantId,
      distanceKm: (firstRoute.distance ?? fallbackDistance * 1000) / 1000,
      durationMin: firstRoute.duration ? Math.max(1, Math.round(firstRoute.duration / 60)) : null,
      isRoadRoute: true,
      coordinates: coords as Array<[number, number]>,
    };
  } catch {
    return fallbackRoute;
  }
}
