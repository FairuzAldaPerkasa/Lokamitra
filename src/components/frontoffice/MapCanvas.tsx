"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import type { Merchant, RoutePreview, ThemeMode } from "@/types/merchant";
import type { LatLng } from "@/lib/geo";
import { isValidCoordinate } from "@/lib/geo";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "@/lib/sample-merchants";
import { FitBoundsIcon, PlusIcon } from "@/components/Icons";
import { useAppPreferences } from "@/context/AppPreferencesContext";

interface MapCanvasProps {
  merchants: Merchant[];
  selectedMerchantId: string | null;
  onSelectMerchant: (merchant: Merchant) => void;
  userOrigin: LatLng | null;
  pickingOrigin: boolean;
  onPickOrigin: (coords: LatLng) => void;
  routePreview: RoutePreview | null;
  theme: ThemeMode;
}

const LIGHT_STYLE =
  "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
const DARK_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const ROUTE_SOURCE_ID = "lokamitra-route-source";
const ROUTE_LAYER_ID = "lokamitra-route-layer";
const CLUSTER_SOURCE_ID = "lokamitra-merchants-cluster-source";
const CLUSTER_CIRCLE_LAYER_ID = "lokamitra-clusters";
const CLUSTER_COUNT_LAYER_ID = "lokamitra-cluster-count";
const UNCLUSTERED_LAYER_ID = "lokamitra-unclustered-point";
const LARGE_DATASET_THRESHOLD = 120;

function createMerchantPinElement(
  merchant: Merchant,
  isSelected: boolean
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute(
    "aria-label",
    `${merchant.name} (${merchant.city})`
  );
  button.setAttribute("aria-pressed", isSelected ? "true" : "false");
  button.style.width = isSelected ? "36px" : "28px";
  button.style.height = isSelected ? "36px" : "28px";
  button.style.borderRadius = "9999px";
  button.style.border = isSelected
    ? "3px solid #003D79"
    : "2.5px solid #FFFFFF";
  button.style.background =
    merchant.status === "inactive"
      ? "#526884"
      : isSelected
        ? "#FFB700"
        : "#003D79";
  button.style.color = isSelected ? "#081F3D" : "#FFFFFF";
  button.style.boxShadow = isSelected
    ? "0 6px 18px rgba(0, 61, 121, 0.42)"
    : "0 3px 10px rgba(11, 31, 58, 0.28)";
  button.style.display = "flex";
  button.style.alignItems = "center";
  button.style.justifyContent = "center";
  button.style.transition = "transform 150ms ease, width 150ms ease, height 150ms ease";
  button.style.cursor = "pointer";
  button.style.zIndex = isSelected ? "20" : "10";
  button.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="5"/></svg>';
  return button;
}

function createOriginPinElement(): HTMLDivElement {
  const el = document.createElement("div");
  el.setAttribute("aria-label", "Active starting point");
  el.style.width = "20px";
  el.style.height = "20px";
  el.style.borderRadius = "9999px";
  el.style.background = "#0D6832";
  el.style.border = "3px solid #FFFFFF";
  el.style.boxShadow = "0 0 0 3px rgba(13, 104, 50, 0.35)";
  return el;
}

export default function MapCanvas({
  merchants,
  selectedMerchantId,
  onSelectMerchant,
  userOrigin,
  pickingOrigin,
  onPickOrigin,
  routePreview,
  theme,
}: MapCanvasProps) {
  const { t } = useAppPreferences();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Map<string, MapLibreMarker>>(new Map());
  const originMarkerRef = useRef<MapLibreMarker | null>(null);
  const validMerchants = useMemo(
    () => merchants.filter((m) => isValidCoordinate(m.latitude, m.longitude)),
    [merchants]
  );
  const pickingOriginRef = useRef(pickingOrigin);
  const onPickOriginRef = useRef(onPickOrigin);
  const onSelectMerchantRef = useRef(onSelectMerchant);
  const merchantsRef = useRef(validMerchants);
  const [mapReady, setMapReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const lastThemeRef = useRef<ThemeMode>(theme);

  pickingOriginRef.current = pickingOrigin;
  onPickOriginRef.current = onPickOrigin;
  onSelectMerchantRef.current = onSelectMerchant;
  merchantsRef.current = validMerchants;

  useEffect(() => {
    let cancelled = false;
    let mapInstance: MapLibreMap | null = null;

    async function init() {
      if (!containerRef.current) return;
      try {
        const maplibregl = (await import("maplibre-gl")).default;
        if (cancelled || !containerRef.current) return;

        // Check WebGL availability cleanly before initializing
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
          center: DEFAULT_MAP_CENTER,
          zoom: DEFAULT_MAP_ZOOM,
          attributionControl: { compact: true },
        });

        mapInstance.on("error", () => {
          // Keep running gracefully even if external basemap tiles are temporarily blocked
        });

        mapInstance.on("load", () => {
          if (cancelled) return;
          setMapReady(true);
        });

        mapInstance.on("click", (event) => {
          if (pickingOriginRef.current) {
            onPickOriginRef.current({
              latitude: Number(event.lngLat.lat.toFixed(6)),
              longitude: Number(event.lngLat.lng.toFixed(6)),
            });
            return;
          }

          if (!mapInstance) return;
          if (mapInstance.getLayer(CLUSTER_CIRCLE_LAYER_ID)) {
            const clusterHits = mapInstance.queryRenderedFeatures(event.point, {
              layers: [CLUSTER_CIRCLE_LAYER_ID],
            });
            if (clusterHits.length > 0) {
              const clusterFeature = clusterHits[0];
              const clusterId = clusterFeature.properties?.cluster_id;
              const geom = clusterFeature.geometry;
              const src = mapInstance.getSource(CLUSTER_SOURCE_ID) as
                | {
                    getClusterExpansionZoom: (
                      id: number
                    ) => Promise<number>;
                  }
                | undefined;
              if (
                src &&
                typeof clusterId === "number" &&
                geom.type === "Point"
              ) {
                src
                  .getClusterExpansionZoom(clusterId)
                  .then((zoom) => {
                    mapInstance?.easeTo({
                      center: geom.coordinates as [number, number],
                      zoom,
                      duration: 400,
                    });
                  })
                  .catch(() => {});
              }
              return;
            }
          }

          if (mapInstance.getLayer(UNCLUSTERED_LAYER_ID)) {
            const pinHits = mapInstance.queryRenderedFeatures(event.point, {
              layers: [UNCLUSTERED_LAYER_ID],
            });
            if (pinHits.length > 0) {
              const hitId = String(pinHits[0].properties?.id || "");
              const found = merchantsRef.current.find((m) => m.id === hitId);
              if (found) {
                onSelectMerchantRef.current(found);
              }
            }
          }
        });

        mapRef.current = mapInstance;
      } catch {
        if (!cancelled) {
          setWebglFailed(true);
        }
      }
    }

    init();

    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      originMarkerRef.current?.remove();
      originMarkerRef.current = null;
      mapInstance?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // Initialize once; theme switches update style cleanly in effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (lastThemeRef.current === theme) return;
    lastThemeRef.current = theme;
    setMapReady(false);
    map.once("styledata", () => {
      setMapReady(true);
    });
    map.setStyle(theme === "dark" ? DARK_STYLE : LIGHT_STYLE);
  }, [theme, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickingOrigin ? "crosshair" : "";
  }, [pickingOrigin]);

  // Render merchant markers (DOM markers for <=120 rows; GPU WebGL clusters for thousands of rows)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFailed) return;

    const useClusterMode = validMerchants.length > LARGE_DATASET_THRESHOLD;

    if (mapReady) {
      try {
        const geojson: GeoJSON.FeatureCollection = useClusterMode
          ? {
              type: "FeatureCollection",
              features: validMerchants.map((m) => ({
                type: "Feature",
                properties: {
                  id: m.id,
                  status: m.status,
                },
                geometry: {
                  type: "Point",
                  coordinates: [m.longitude, m.latitude],
                },
              })),
            }
          : { type: "FeatureCollection", features: [] };

        const existingSrc = map.getSource(CLUSTER_SOURCE_ID) as
          | { setData: (data: GeoJSON.FeatureCollection) => void }
          | undefined;

        if (existingSrc) {
          existingSrc.setData(geojson);
        } else if (useClusterMode) {
          map.addSource(CLUSTER_SOURCE_ID, {
            type: "geojson",
            data: geojson,
            cluster: true,
            clusterMaxZoom: 13,
            clusterRadius: 46,
          });

          map.addLayer({
            id: CLUSTER_CIRCLE_LAYER_ID,
            type: "circle",
            source: CLUSTER_SOURCE_ID,
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "#003D79",
              "circle-radius": [
                "step",
                ["get", "point_count"],
                18,
                25,
                22,
                150,
                27,
              ],
              "circle-stroke-width": 2.5,
              "circle-stroke-color": "#FFB700",
            },
          });

          map.addLayer({
            id: CLUSTER_COUNT_LAYER_ID,
            type: "symbol",
            source: CLUSTER_SOURCE_ID,
            filter: ["has", "point_count"],
            layout: {
              "text-field": "{point_count_abbreviated}",
              "text-size": 12,
            },
            paint: {
              "text-color": "#FFFFFF",
            },
          });

          map.addLayer({
            id: UNCLUSTERED_LAYER_ID,
            type: "circle",
            source: CLUSTER_SOURCE_ID,
            filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-color": [
                "case",
                ["==", ["get", "status"], "inactive"],
                "#526884",
                "#003D79",
              ],
              "circle-radius": 7,
              "circle-stroke-width": 2,
              "circle-stroke-color": "#FFFFFF",
            },
          });
        }
      } catch {
        // Ignore style transition race safely
      }
    }

    let cancelled = false;
    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (cancelled || !mapRef.current) return;

      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();

      const domTargets = useClusterMode
        ? validMerchants.filter((m) => m.id === selectedMerchantId)
        : validMerchants;

      for (const merchant of domTargets) {
        const isSelected = merchant.id === selectedMerchantId;
        const el = createMerchantPinElement(merchant, isSelected);
        el.addEventListener("click", (event) => {
          event.stopPropagation();
          onSelectMerchantRef.current(merchant);
        });
        const marker = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([merchant.longitude, merchant.latitude])
          .addTo(map);
        markersRef.current.set(merchant.id, marker);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [validMerchants, selectedMerchantId, mapReady, webglFailed]);

  // Render user origin marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFailed) return;

    let cancelled = false;
    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (cancelled || !mapRef.current) return;
      if (!userOrigin || !isValidCoordinate(userOrigin.latitude, userOrigin.longitude)) {
        originMarkerRef.current?.remove();
        originMarkerRef.current = null;
        return;
      }
      if (!originMarkerRef.current) {
        originMarkerRef.current = new maplibregl.Marker({
          element: createOriginPinElement(),
          anchor: "center",
        })
          .setLngLat([userOrigin.longitude, userOrigin.latitude])
          .addTo(map);
      } else {
        originMarkerRef.current.setLngLat([
          userOrigin.longitude,
          userOrigin.latitude,
        ]);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [userOrigin, mapReady, webglFailed]);

  // Fly to selected merchant
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedMerchantId || webglFailed) return;
    const target = validMerchants.find((m) => m.id === selectedMerchantId);
    if (!target || !isValidCoordinate(target.latitude, target.longitude)) return;
    map.flyTo({
      center: [target.longitude, target.latitude],
      zoom: Math.max(map.getZoom(), 14),
      duration: 600,
    });
  }, [selectedMerchantId, validMerchants, webglFailed]);

  // Draw route preview GeoJSON layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglFailed) return;

    try {
      const source = map.getSource(ROUTE_SOURCE_ID) as
        | { setData: (data: GeoJSON.FeatureCollection) => void }
        | undefined;

      const geojson: GeoJSON.FeatureCollection = routePreview
        ? {
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                properties: {},
                geometry: {
                  type: "LineString",
                  coordinates: routePreview.coordinates,
                },
              },
            ],
          }
        : { type: "FeatureCollection", features: [] };

      if (source) {
        source.setData(geojson);
      } else if (routePreview) {
        map.addSource(ROUTE_SOURCE_ID, {
          type: "geojson",
          data: geojson,
        });
        map.addLayer({
          id: ROUTE_LAYER_ID,
          type: "line",
          source: ROUTE_SOURCE_ID,
          layout: {
            "line-join": "round",
            "line-cap": "round",
          },
          paint: {
            "line-color": theme === "dark" ? "#FFB700" : "#003D79",
            "line-width": 4.5,
            "line-opacity": 0.9,
          },
        });
      }

      if (routePreview && routePreview.coordinates.length >= 2) {
        const lngs = routePreview.coordinates.map((c) => c[0]);
        const lats = routePreview.coordinates.map((c) => c[1]);
        map.fitBounds(
          [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
          ],
          { padding: 72, duration: 550 }
        );
      }
    } catch {
      // Ignore style-loading race safely
    }
  }, [routePreview, mapReady, theme, webglFailed]);

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || validMerchants.length === 0) return;
    const lngs = validMerchants.map((m) => m.longitude);
    const lats = validMerchants.map((m) => m.latitude);
    if (userOrigin && isValidCoordinate(userOrigin.latitude, userOrigin.longitude)) {
      lngs.push(userOrigin.longitude);
      lats.push(userOrigin.latitude);
    }
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    if (minLng === maxLng && minLat === maxLat) {
      map.flyTo({ center: [minLng, minLat], zoom: 14 });
      return;
    }
    map.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      { padding: 64, duration: 550 }
    );
  };

  if (webglFailed) {
    return (
      <FallbackCoordinateMap
        merchants={validMerchants}
        selectedMerchantId={selectedMerchantId}
        onSelectMerchant={onSelectMerchant}
        userOrigin={userOrigin}
        pickingOrigin={pickingOrigin}
        onPickOrigin={onPickOrigin}
        routePreview={routePreview}
        notice={t.mapFallbackNotice}
      />
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-subtle">
      <div ref={containerRef} className="h-full w-full" />

      {/* Custom accessible map controls */}
      <div className="absolute right-3 top-3 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          aria-label={t.mapZoomIn}
          title={t.mapZoomIn}
          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink-primary shadow-float transition-colors hover:bg-subtle"
        >
          <PlusIcon className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          aria-label={t.mapZoomOut}
          title={t.mapZoomOut}
          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-lg font-bold text-ink-primary shadow-float transition-colors hover:bg-subtle"
        >
          <span aria-hidden="true">-</span>
        </button>
        <button
          type="button"
          onClick={handleFitAll}
          aria-label={t.mapFitAll}
          title={t.mapFitAll}
          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink-primary shadow-float transition-colors hover:bg-subtle"
        >
          <FitBoundsIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

interface FallbackMapProps {
  merchants: Merchant[];
  selectedMerchantId: string | null;
  onSelectMerchant: (merchant: Merchant) => void;
  userOrigin: LatLng | null;
  pickingOrigin: boolean;
  onPickOrigin: (coords: LatLng) => void;
  routePreview: RoutePreview | null;
  notice: string;
}

function FallbackCoordinateMap({
  merchants,
  selectedMerchantId,
  onSelectMerchant,
  userOrigin,
  pickingOrigin,
  onPickOrigin,
  routePreview,
  notice,
}: FallbackMapProps) {
  const bounds = useMemo(() => {
    const lats = merchants.map((m) => m.latitude);
    const lngs = merchants.map((m) => m.longitude);
    if (userOrigin) {
      lats.push(userOrigin.latitude);
      lngs.push(userOrigin.longitude);
    }
    const minLat = lats.length ? Math.min(...lats) - 0.15 : -8.9;
    const maxLat = lats.length ? Math.max(...lats) + 0.15 : -5.9;
    const minLng = lngs.length ? Math.min(...lngs) - 0.25 : 106.5;
    const maxLng = lngs.length ? Math.max(...lngs) + 0.25 : 115.4;
    return { minLat, maxLat, minLng, maxLng };
  }, [merchants, userOrigin]);

  const toPct = (lat: number, lng: number) => ({
    x: ((lng - bounds.minLng) / Math.max(0.01, bounds.maxLng - bounds.minLng)) * 88 + 6,
    y: ((bounds.maxLat - lat) / Math.max(0.01, bounds.maxLat - bounds.minLat)) * 80 + 10,
  });

  const handleSurfaceClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!pickingOrigin) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const xPct = ((event.clientX - rect.left) / rect.width - 0.06) / 0.88;
    const yPct = ((event.clientY - rect.top) / rect.height - 0.1) / 0.8;
    const lng = bounds.minLng + xPct * (bounds.maxLng - bounds.minLng);
    const lat = bounds.maxLat - yPct * (bounds.maxLat - bounds.minLat);
    onPickOrigin({
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
    });
  };

  return (
    <div
      onClick={handleSurfaceClick}
      className={`relative h-full w-full overflow-hidden bg-subtle ${
        pickingOrigin ? "cursor-crosshair" : ""
      }`}
    >
      <div className="absolute left-3 right-3 top-3 z-10 rounded-control border border-status-warn-border bg-status-warn-bg px-3 py-2 text-xs font-medium text-status-warn-ink">
        {notice}
      </div>

      {/* SVG coordinate projection fallback */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="h-full w-full"
        aria-hidden="true"
      >
        {[20, 40, 60, 80].map((pos) => (
          <React.Fragment key={pos}>
            <line
              x1={pos}
              y1={0}
              x2={pos}
              y2={100}
              stroke="var(--border-subtle)"
              strokeWidth="0.3"
            />
            <line
              x1={0}
              y1={pos}
              x2={100}
              y2={pos}
              stroke="var(--border-subtle)"
              strokeWidth="0.3"
            />
          </React.Fragment>
        ))}

        {routePreview && routePreview.coordinates.length >= 2 && (
          <polyline
            fill="none"
            stroke="var(--brand-primary)"
            strokeWidth="0.8"
            strokeDasharray="1.8 1.2"
            points={routePreview.coordinates
              .map(([lng, lat]) => {
                const pt = toPct(lat, lng);
                return `${pt.x},${pt.y}`;
              })
              .join(" ")}
          />
        )}
      </svg>

      {userOrigin && (() => {
        const pt = toPct(userOrigin.latitude, userOrigin.longitude);
        return (
          <div
            style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 h-5 w-5 rounded-full border-2 border-white bg-status-success-ink shadow-float"
            aria-label="Active starting point"
          />
        );
      })()}

      {merchants.map((merchant) => {
        const pt = toPct(merchant.latitude, merchant.longitude);
        const isSelected = merchant.id === selectedMerchantId;
        return (
          <button
            key={merchant.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectMerchant(merchant);
            }}
            style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
            aria-label={`${merchant.name} (${merchant.city})`}
            aria-pressed={isSelected}
            className={`absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-full border-2 font-bold shadow-float transition-transform hover:scale-110 ${
              isSelected
                ? "z-20 h-9 w-9 border-[#003D79] bg-[#FFB700] text-[#081F3D]"
                : "z-10 h-7 w-7 border-white bg-[#003D79] text-white"
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full bg-current" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
