"use client";

import React, { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import type { ThemeMode } from "@/types/merchant";
import { isValidCoordinate } from "@/lib/geo";

interface MiniMapPinPickerProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
  theme: ThemeMode;
}

const LIGHT_STYLE =
  "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
const DARK_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export default function MiniMapPinPicker({
  latitude,
  longitude,
  onChange,
  theme,
}: MiniMapPinPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<MapLibreMarker | null>(null);
  const onChangeRef = useRef(onChange);
  const [webglFailed, setWebglFailed] = useState(false);

  onChangeRef.current = onChange;

  const safeLat = isValidCoordinate(latitude, longitude) ? latitude : -6.2088;
  const safeLng = isValidCoordinate(latitude, longitude) ? longitude : 106.8224;

  useEffect(() => {
    let cancelled = false;
    let mapInstance: MapLibreMap | null = null;

    async function init() {
      if (!containerRef.current) return;
      try {
        const maplibregl = (await import("maplibre-gl")).default;
        if (cancelled || !containerRef.current) return;

        const testCanvas = document.createElement("canvas");
        const gl =
          testCanvas.getContext("webgl2") ||
          testCanvas.getContext("webgl") ||
          testCanvas.getContext("experimental-webgl");
        if (!gl) {
          setWebglFailed(true);
          return;
        }

        mapInstance = new maplibregl.Map({
          container: containerRef.current,
          style: theme === "dark" ? DARK_STYLE : LIGHT_STYLE,
          center: [safeLng, safeLat],
          zoom: 12,
          attributionControl: false,
        });

        const markerEl = document.createElement("div");
        markerEl.style.width = "22px";
        markerEl.style.height = "22px";
        markerEl.style.borderRadius = "9999px";
        markerEl.style.background = "#FFB700";
        markerEl.style.border = "3px solid #003D79";
        markerEl.style.boxShadow = "0 4px 12px rgba(0, 61, 121, 0.35)";

        markerRef.current = new maplibregl.Marker({
          element: markerEl,
          anchor: "center",
        })
          .setLngLat([safeLng, safeLat])
          .addTo(mapInstance);

        mapInstance.on("click", (event) => {
          const nextLat = Number(event.lngLat.lat.toFixed(6));
          const nextLng = Number(event.lngLat.lng.toFixed(6));
          markerRef.current?.setLngLat([nextLng, nextLat]);
          onChangeRef.current(nextLat, nextLng);
        });

        mapRef.current = mapInstance;
      } catch {
        if (!cancelled) setWebglFailed(true);
      }
    }

    init();

    return () => {
      cancelled = true;
      markerRef.current?.remove();
      markerRef.current = null;
      mapInstance?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (!isValidCoordinate(latitude, longitude)) return;
    markerRef.current.setLngLat([longitude, latitude]);
  }, [latitude, longitude]);

  if (webglFailed) {
    // Interactive coordinate grid fallback (Java / Bali region bounding box)
    const minLat = -9.0;
    const maxLat = -5.5;
    const minLng = 105.0;
    const maxLng = 116.0;
    const clamp = (v: number, min: number, max: number) =>
      Math.max(min, Math.min(max, v));
    const px = ((clamp(safeLng, minLng, maxLng) - minLng) / (maxLng - minLng)) * 100;
    const py = ((maxLat - clamp(safeLat, minLat, maxLat)) / (maxLat - minLat)) * 100;

    return (
      <div
        role="button"
        tabIndex={0}
        aria-label="Pick coordinates on grid"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
          const ry = clamp((e.clientY - rect.top) / rect.height, 0, 1);
          const nextLng = Number((minLng + rx * (maxLng - minLng)).toFixed(6));
          const nextLat = Number((maxLat - ry * (maxLat - minLat)).toFixed(6));
          onChange(nextLat, nextLng);
        }}
        onKeyDown={(e) => {
          const step = 0.05;
          if (e.key === "ArrowUp") onChange(Number((safeLat + step).toFixed(6)), safeLng);
          if (e.key === "ArrowDown") onChange(Number((safeLat - step).toFixed(6)), safeLng);
          if (e.key === "ArrowLeft") onChange(safeLat, Number((safeLng - step).toFixed(6)));
          if (e.key === "ArrowRight") onChange(safeLat, Number((safeLng + step).toFixed(6)));
        }}
        className="relative h-[190px] w-full cursor-crosshair overflow-hidden rounded-control border border-line-strong bg-subtle"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
          {[25, 50, 75].map((n) => (
            <React.Fragment key={n}>
              <line x1={n} y1={0} x2={n} y2={100} stroke="var(--border-subtle)" strokeWidth="0.5" />
              <line x1={0} y1={n} x2={100} y2={n} stroke="var(--border-subtle)" strokeWidth="0.5" />
            </React.Fragment>
          ))}
        </svg>
        <div
          style={{ left: `${px}%`, top: `${py}%` }}
          className="absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#003D79] bg-[#FFB700]"
        />
        <span className="absolute bottom-2 left-2 rounded-control bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-primary border border-line-subtle tabular-nums">
          {safeLat.toFixed(4)}, {safeLng.toFixed(4)}
        </span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-[200px] w-full cursor-crosshair overflow-hidden rounded-control border border-line-strong bg-subtle"
    />
  );
}
