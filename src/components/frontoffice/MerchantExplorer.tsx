"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type {
  LocaleCode,
  Merchant,
  RoutePreview,
} from "@/types/merchant";
import { useAppPreferences } from "@/context/AppPreferencesContext";
import {
  getCategoryLabel,
  getCategoryListboxOptions,
  resolveCategoryCode,
} from "@/lib/categories";
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  buildWazeUrl,
  calculateDistanceKm,
  fetchRoutePreview,
  formatCoordinate,
  formatDistance,
  isValidCoordinate,
  type LatLng,
} from "@/lib/geo";
import { LokaMitraLogo } from "@/components/LokaMitraLogo";
import { HeaderControls } from "@/components/HeaderControls";
import { Listbox } from "@/components/ui/Listbox";
import {
  CardIcon,
  ClockIcon,
  CloseIcon,
  ExternalIcon,
  LocateIcon,
  PanelToggleIcon,
  PhoneIcon,
  PinPickIcon,
  RouteIcon,
  SearchIcon,
  WarningIcon,
} from "@/components/Icons";

const MapCanvas = dynamic(
  () => import("@/components/frontoffice/MapCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-subtle text-sm text-ink-secondary">
        Loading map...
      </div>
    ),
  }
);

type SortOption = "nearest" | "name" | "city";
type SheetSnap = "compact" | "list" | "full";

interface EnrichedMerchant extends Merchant {
  distanceKm: number | null;
}

export function MerchantExplorer() {
  const { locale, theme, t } = useAppPreferences();

  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("nearest");

  const [selectedMerchantId, setSelectedMerchantId] = useState<string | null>(
    null
  );
  const [userOrigin, setUserOrigin] = useState<LatLng | null>(null);
  const [originKind, setOriginKind] = useState<"gps" | "manual" | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [pickingOrigin, setPickingOrigin] = useState(false);

  const [routePreview, setRoutePreview] = useState<RoutePreview | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("list");

  const loadMerchants = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch("/api/merchants", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      setMerchants(Array.isArray(data.merchants) ? data.merchants : []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Network error"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMerchants();
  }, [loadMerchants]);

  const categoryOptions = useMemo(
    () => [
      { value: "ALL", label: t.allCategories },
      ...getCategoryListboxOptions(locale),
    ],
    [locale, t.allCategories]
  );

  const sortOptions = useMemo(
    () => [
      { value: "nearest" as SortOption, label: t.sortNearest },
      { value: "name" as SortOption, label: t.sortName },
      { value: "city" as SortOption, label: t.sortCity },
    ],
    [t.sortNearest, t.sortName, t.sortCity]
  );

  const visibleMerchants: EnrichedMerchant[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: EnrichedMerchant[] = merchants
      .filter((m) => {
        const mCatCode = resolveCategoryCode(m.category) ?? m.category;
        if (selectedCategory !== "ALL" && mCatCode !== selectedCategory) {
          return false;
        }
        if (!q) return true;
        const localizedCat = getCategoryLabel(m.category, locale).toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.address.toLowerCase().includes(q) ||
          m.city.toLowerCase().includes(q) ||
          localizedCat.includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.paymentMethods.toLowerCase().includes(q)
        );
      })
      .map((m) => ({
        ...m,
        distanceKm:
          userOrigin && isValidCoordinate(m.latitude, m.longitude)
            ? calculateDistanceKm(userOrigin, {
                latitude: m.latitude,
                longitude: m.longitude,
              })
            : null,
      }));

    list.sort((a, b) => {
      if (sortBy === "nearest" && userOrigin) {
        return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
      }
      if (sortBy === "city") {
        const cityCmp = a.city.localeCompare(b.city);
        return cityCmp !== 0 ? cityCmp : a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });

    return list;
  }, [merchants, searchQuery, selectedCategory, sortBy, userOrigin, locale]);

  const selectedMerchant = useMemo(
    () => visibleMerchants.find((m) => m.id === selectedMerchantId) ?? null,
    [visibleMerchants, selectedMerchantId]
  );

  const handleUseMyLocation = () => {
    setLocationError(null);
    setPickingOrigin(false);
    if (!navigator.geolocation) {
      setLocationError(t.gpsUnsupportedError);
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserOrigin({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        });
        setOriginKind("gps");
        setSortBy("nearest");
        setLocatingGps(false);
      },
      () => {
        setLocatingGps(false);
        setLocationError(t.gpsDeniedError);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePickOrigin = (coords: LatLng) => {
    setUserOrigin(coords);
    setOriginKind("manual");
    setPickingOrigin(false);
    setLocationError(null);
    setSortBy("nearest");
    setRoutePreview(null);
  };

  const handleSelectMerchant = (merchant: Merchant) => {
    setSelectedMerchantId(merchant.id);
    if (routePreview && routePreview.merchantId !== merchant.id) {
      setRoutePreview(null);
    }
    setSheetSnap("full");
  };

  const handlePreviewRoute = async () => {
    if (
      !selectedMerchant ||
      !userOrigin ||
      !isValidCoordinate(selectedMerchant.latitude, selectedMerchant.longitude)
    ) {
      return;
    }
    setRouteLoading(true);
    const preview = await fetchRoutePreview(selectedMerchant.id, userOrigin, {
      latitude: selectedMerchant.latitude,
      longitude: selectedMerchant.longitude,
    });
    setRoutePreview(preview);
    setRouteLoading(false);
  };

  const resetAllFilters = () => {
    setSearchQuery("");
    setSelectedCategory("ALL");
  };

  const sheetHeightClass =
    sheetSnap === "compact"
      ? "h-[168px]"
      : sheetSnap === "full"
        ? "h-[78dvh]"
        : "h-[46dvh]";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas">
      <a
        href="#merchant-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-control focus:bg-brand-gold focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-on-gold"
      >
        {t.skipToMain}
      </a>

      {/* Corporate Navy Header with Mandiri Gold hairline accent */}
      <header className="z-30 flex h-[62px] shrink-0 items-center justify-between gap-3 border-b-2 border-[#FFB700] bg-[#003D79] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="shrink-0 focus-visible:outline-[#FFB700]">
            <LokaMitraLogo onDarkHeader />
          </Link>
          <span className="hidden h-5 w-px bg-white/25 md:block" aria-hidden="true" />
          <span className="hidden truncate text-xs font-medium text-white/90 md:block">
            {t.brandTagline}
          </span>
        </div>

        <nav className="flex items-center gap-2" aria-label="Primary navigation">
          <Link
            href="/kelola"
            className="inline-flex min-h-[40px] items-center rounded-control border border-[#FFB700] bg-[#FFB700] px-3 py-1.5 text-xs font-bold text-[#081F3D] transition-colors hover:bg-[#FFC933] sm:px-3.5 sm:text-sm"
          >
            {t.navBackoffice}
          </Link>
          <HeaderControls onDarkHeader />
        </nav>
      </header>

      {/* Main Split Map Explorer */}
      <main
        id="merchant-main"
        className="relative flex min-h-0 flex-1 overflow-hidden"
      >
        {/* Desktop & Tablet Docked Rail */}
        <aside
          className={`hidden sm:flex shrink-0 flex-col border-r border-line-subtle bg-surface transition-[width] duration-150 ${
            sidebarOpen ? "w-[330px] lg:w-[410px]" : "w-0 overflow-hidden border-r-0"
          }`}
          aria-label={t.explorerHeading}
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <DirectoryControls
              t={t}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              categoryOptions={categoryOptions}
              sortBy={sortBy}
              onSortChange={setSortBy}
              sortOptions={sortOptions}
              locatingGps={locatingGps}
              onUseMyLocation={handleUseMyLocation}
              pickingOrigin={pickingOrigin}
              onTogglePickOrigin={() => {
                setLocationError(null);
                setPickingOrigin((prev) => !prev);
              }}
              userOrigin={userOrigin}
              originKind={originKind}
              onClearOrigin={() => {
                setUserOrigin(null);
                setOriginKind(null);
                setRoutePreview(null);
              }}
              locationError={locationError}
              merchantCount={visibleMerchants.length}
              collapseControl={
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label={t.collapseSidebar}
                  title={t.collapseSidebar}
                  className="inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-control border border-line-subtle text-ink-secondary hover:bg-subtle hover:text-ink-primary"
                >
                  <PanelToggleIcon className="h-4 w-4" />
                </button>
              }
            />

            <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-4">
              {selectedMerchant ? (
                <MerchantDetailCard
                  merchant={selectedMerchant}
                  locale={locale}
                  t={t}
                  userOrigin={userOrigin}
                  routePreview={
                    routePreview?.merchantId === selectedMerchant.id
                      ? routePreview
                      : null
                  }
                  routeLoading={routeLoading}
                  onPreviewRoute={handlePreviewRoute}
                  onClearRoute={() => setRoutePreview(null)}
                  onClose={() => setSelectedMerchantId(null)}
                />
              ) : (
                <MerchantListContent
                  locale={locale}
                  t={t}
                  loading={loading}
                  errorMsg={errorMsg}
                  onRetry={loadMerchants}
                  merchants={visibleMerchants}
                  selectedMerchantId={selectedMerchantId}
                  onSelect={handleSelectMerchant}
                  onResetFilters={resetAllFilters}
                />
              )}
            </div>
          </div>
        </aside>

        {/* Map Canvas Container */}
        <section className="relative min-w-0 flex-1" aria-label="Interactive merchant map">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="absolute left-3 top-3 z-20 hidden sm:inline-flex min-h-[44px] items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 text-sm font-semibold text-ink-primary shadow-float hover:bg-subtle"
            >
              <PanelToggleIcon className="h-4 w-4" />
              <span>{t.expandSidebar}</span>
            </button>
          )}

          {pickingOrigin && (
            <div
              role="status"
              className="absolute left-3 right-16 top-3 z-20 flex items-center justify-between gap-2 rounded-control border border-brand-primary bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink-primary shadow-float sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:text-sm"
            >
              <span className="inline-flex items-center gap-2">
                <PinPickIcon className="h-4 w-4 shrink-0 text-brand-primary" />
                <span>{t.pickOriginBanner}</span>
              </span>
              <button
                type="button"
                onClick={() => setPickingOrigin(false)}
                className="shrink-0 rounded-control border border-line-strong px-2.5 py-1 text-xs font-semibold hover:bg-subtle"
              >
                {t.cancelPickOrigin}
              </button>
            </div>
          )}

          <MapCanvas
            merchants={visibleMerchants}
            selectedMerchantId={selectedMerchantId}
            onSelectMerchant={handleSelectMerchant}
            userOrigin={userOrigin}
            pickingOrigin={pickingOrigin}
            onPickOrigin={handlePickOrigin}
            routePreview={routePreview}
            theme={theme}
          />

          {/* Mobile Bottom Sheet (< 640px) */}
          <div
            className={`sm:hidden fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-[14px] border-t border-line-strong bg-surface shadow-dialog transition-[height] duration-150 ${sheetHeightClass}`}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-line-subtle px-3 py-2">
              <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                {visibleMerchants.length} {t.merchantCount}
              </span>
              <div className="flex items-center gap-1" role="group" aria-label="Sheet size">
                {(["compact", "list", "full"] as SheetSnap[]).map((snap) => (
                  <button
                    key={snap}
                    type="button"
                    onClick={() => setSheetSnap(snap)}
                    aria-pressed={sheetSnap === snap}
                    className={`min-h-[36px] rounded-control px-2.5 text-xs font-semibold transition-colors ${
                      sheetSnap === snap
                        ? "bg-brand-primary text-brand-on-primary"
                        : "bg-subtle text-ink-secondary"
                    }`}
                  >
                    {snap === "compact"
                      ? t.sheetCompact
                      : snap === "list"
                        ? t.sheetList
                        : t.sheetFull}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pb-4">
              {sheetSnap !== "compact" && (
                <DirectoryControls
                  t={t}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  selectedCategory={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                  categoryOptions={categoryOptions}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  sortOptions={sortOptions}
                  locatingGps={locatingGps}
                  onUseMyLocation={handleUseMyLocation}
                  pickingOrigin={pickingOrigin}
                  onTogglePickOrigin={() => {
                    setLocationError(null);
                    setPickingOrigin((prev) => !prev);
                    setSheetSnap("compact");
                  }}
                  userOrigin={userOrigin}
                  originKind={originKind}
                  onClearOrigin={() => {
                    setUserOrigin(null);
                    setOriginKind(null);
                    setRoutePreview(null);
                  }}
                  locationError={locationError}
                  merchantCount={visibleMerchants.length}
                  compact
                />
              )}

              <div className="px-3 pb-2">
                {selectedMerchant ? (
                  <MerchantDetailCard
                    merchant={selectedMerchant}
                    locale={locale}
                    t={t}
                    userOrigin={userOrigin}
                    routePreview={
                      routePreview?.merchantId === selectedMerchant.id
                        ? routePreview
                        : null
                    }
                    routeLoading={routeLoading}
                    onPreviewRoute={handlePreviewRoute}
                    onClearRoute={() => setRoutePreview(null)}
                    onClose={() => setSelectedMerchantId(null)}
                  />
                ) : (
                  <MerchantListContent
                    locale={locale}
                    t={t}
                    loading={loading}
                    errorMsg={errorMsg}
                    onRetry={loadMerchants}
                    merchants={visibleMerchants}
                    selectedMerchantId={selectedMerchantId}
                    onSelect={handleSelectMerchant}
                    onResetFilters={resetAllFilters}
                  />
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

interface DirectoryControlsProps {
  t: ReturnType<typeof useAppPreferences>["t"];
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedCategory: string;
  onCategoryChange: (val: string) => void;
  categoryOptions: Array<{ value: string; label: string }>;
  sortBy: SortOption;
  onSortChange: (val: SortOption) => void;
  sortOptions: Array<{ value: SortOption; label: string }>;
  locatingGps: boolean;
  onUseMyLocation: () => void;
  pickingOrigin: boolean;
  onTogglePickOrigin: () => void;
  userOrigin: LatLng | null;
  originKind: "gps" | "manual" | null;
  onClearOrigin: () => void;
  locationError: string | null;
  merchantCount: number;
  collapseControl?: React.ReactNode;
  compact?: boolean;
}

function DirectoryControls({
  t,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  categoryOptions,
  sortBy,
  onSortChange,
  sortOptions,
  locatingGps,
  onUseMyLocation,
  pickingOrigin,
  onTogglePickOrigin,
  userOrigin,
  originKind,
  onClearOrigin,
  locationError,
  merchantCount,
  collapseControl,
  compact = false,
}: DirectoryControlsProps) {
  return (
    <div className={`shrink-0 space-y-3 ${compact ? "p-3" : "p-3.5"}`}>
      {!compact && (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-ink-primary">
              {t.explorerHeading}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <span className="tabular-nums font-medium">
                {merchantCount} {t.merchantCount}
              </span>
            </div>
          </div>
          {collapseControl}
        </div>
      )}

      {/* Search field */}
      <div>
        <label htmlFor={compact ? "search-mobile" : "search-desktop"} className="sr-only">
          {t.searchLabel}
        </label>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            id={compact ? "search-mobile" : "search-desktop"}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted"
          />
        </div>
      </div>

      {/* Category & Sort Listboxes */}
      <div className="grid grid-cols-2 gap-2.5">
        <Listbox<string>
          label={compact ? undefined : t.categoryLabel}
          ariaLabel={t.categoryLabel}
          value={selectedCategory}
          onChange={onCategoryChange}
          options={categoryOptions}
          compact={compact}
        />
        <Listbox<SortOption>
          label={compact ? undefined : t.sortLabel}
          ariaLabel={t.sortLabel}
          value={sortBy}
          onChange={onSortChange}
          options={sortOptions}
          compact={compact}
        />
      </div>

      {/* Location Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onUseMyLocation}
          disabled={locatingGps}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control bg-brand-primary px-2.5 text-xs font-semibold text-brand-on-primary transition-colors hover:bg-brand-primary-hover disabled:opacity-60"
        >
          <LocateIcon className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {locatingGps ? t.locating : t.useMyLocation}
          </span>
        </button>

        <button
          type="button"
          onClick={onTogglePickOrigin}
          aria-pressed={pickingOrigin}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border px-2.5 text-xs font-semibold transition-colors ${
            pickingOrigin
              ? "border-brand-primary bg-brand-gold text-brand-on-gold"
              : "border-line-strong bg-surface text-ink-primary hover:bg-subtle"
          }`}
        >
          <PinPickIcon className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {pickingOrigin ? t.cancelPickOrigin : t.pickOriginOnMap}
          </span>
        </button>
      </div>

      {userOrigin && (
        <div className="flex items-center justify-between gap-2 rounded-control border border-status-success-border bg-status-success-bg px-3 py-2 text-xs text-status-success-ink">
          <span className="min-w-0 truncate font-medium tabular-nums">
            {t.originActiveLabel} ({originKind === "gps" ? t.originGpsLabel : t.originManualLabel}):{" "}
            {userOrigin.latitude.toFixed(4)}, {userOrigin.longitude.toFixed(4)}
          </span>
          <button
            type="button"
            onClick={onClearOrigin}
            aria-label={t.clearOrigin}
            className="shrink-0 rounded-control p-1 hover:bg-black/10"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {locationError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control border border-status-warn-border bg-status-warn-bg px-3 py-2 text-xs font-medium text-status-warn-ink"
        >
          <WarningIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{locationError}</span>
        </div>
      )}
    </div>
  );
}

interface MerchantListContentProps {
  locale: LocaleCode;
  t: ReturnType<typeof useAppPreferences>["t"];
  loading: boolean;
  errorMsg: string | null;
  onRetry: () => void;
  merchants: EnrichedMerchant[];
  selectedMerchantId: string | null;
  onSelect: (merchant: Merchant) => void;
  onResetFilters: () => void;
}

function MerchantListContent({
  locale,
  t,
  loading,
  errorMsg,
  onRetry,
  merchants,
  selectedMerchantId,
  onSelect,
  onResetFilters,
}: MerchantListContentProps) {
  const [renderLimit, setRenderLimit] = useState(60);

  useEffect(() => {
    setRenderLimit(60);
  }, [merchants]);
  if (loading) {
    return (
      <div role="status" className="space-y-2.5 py-4">
        <p className="text-sm font-medium text-ink-secondary">{t.loadingMerchants}</p>
        {[1, 2, 3].map((row) => (
          <div
            key={row}
            className="h-[88px] rounded-panel border border-line-subtle bg-subtle"
          />
        ))}
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div
        role="alert"
        className="rounded-panel border border-status-danger-border bg-status-danger-bg p-4 text-status-danger-ink"
      >
        <div className="flex items-start gap-2">
          <WarningIcon className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-2">
            <p className="text-sm font-bold">{t.errorLoadingTitle}</p>
            <p className="text-xs">{errorMsg}</p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[40px] items-center rounded-control bg-destructive px-3.5 text-xs font-semibold text-on-destructive hover:bg-destructive-hover"
            >
              {t.retryButton}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (merchants.length === 0) {
    return (
      <div className="rounded-panel border border-line-subtle bg-subtle p-5 text-center">
        <p className="text-sm font-bold text-ink-primary">{t.emptyMerchantsTitle}</p>
        <p className="mt-1 text-xs text-ink-secondary">{t.emptyMerchantsDesc}</p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-3 inline-flex min-h-[40px] items-center rounded-control border border-line-strong bg-surface px-3.5 text-xs font-semibold text-ink-primary hover:bg-subtle"
        >
          {t.resetFilters}
        </button>
      </div>
    );
  }

  const slicedMerchants = merchants.slice(0, renderLimit);
  const remainingCount = merchants.length - slicedMerchants.length;

  return (
    <div className="space-y-2.5">
      <ul className="space-y-2" aria-label={t.explorerHeading}>
        {slicedMerchants.map((merchant) => {
        const isSelected = merchant.id === selectedMerchantId;
        return (
          <li key={merchant.id}>
            <button
              type="button"
              onClick={() => onSelect(merchant)}
              aria-pressed={isSelected}
              className={`w-full rounded-panel border p-3 text-left transition-colors ${
                isSelected
                  ? "border-brand-primary bg-subtle"
                  : "border-line-subtle bg-surface hover:border-line-strong hover:bg-subtle"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink-primary">
                    {merchant.name}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-ink-secondary">
                    {getCategoryLabel(merchant.category, locale)}
                  </p>
                </div>
                {merchant.distanceKm !== null && (
                  <span className="shrink-0 rounded-control bg-brand-primary px-2 py-0.5 text-xs font-bold text-brand-on-primary tabular-nums">
                    {formatDistance(merchant.distanceKm)}
                  </span>
                )}
              </div>

              <p className="mt-2 line-clamp-2 text-xs text-ink-secondary">
                {merchant.address}, {merchant.city}
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="truncate text-ink-muted">
                  {merchant.paymentMethods || merchant.operatingHours}
                </span>
                <span
                  className={`shrink-0 rounded-control border px-1.5 py-0.5 text-[11px] font-semibold ${
                    merchant.status === "active"
                      ? "border-status-success-border bg-status-success-bg text-status-success-ink"
                      : "border-status-warn-border bg-status-warn-bg text-status-warn-ink"
                  }`}
                >
                  {merchant.status === "active"
                    ? t.activeBadge
                    : t.inactiveBadge}
                </span>
              </div>
            </button>
          </li>
        );
      })}
      </ul>
      {remainingCount > 0 && (
        <button
          type="button"
          onClick={() => setRenderLimit((prev) => prev + 60)}
          className="inline-flex min-h-[42px] w-full items-center justify-center rounded-control border border-line-strong bg-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-surface tabular-nums"
        >
          +{Math.min(60, remainingCount)} ({slicedMerchants.length} / {merchants.length})
        </button>
      )}
    </div>
  );
}

interface MerchantDetailCardProps {
  merchant: EnrichedMerchant;
  locale: LocaleCode;
  t: ReturnType<typeof useAppPreferences>["t"];
  userOrigin: LatLng | null;
  routePreview: RoutePreview | null;
  routeLoading: boolean;
  onPreviewRoute: () => void;
  onClearRoute: () => void;
  onClose: () => void;
}

function MerchantDetailCard({
  merchant,
  locale,
  t,
  userOrigin,
  routePreview,
  routeLoading,
  onPreviewRoute,
  onClearRoute,
  onClose,
}: MerchantDetailCardProps) {
  const dest: LatLng = {
    latitude: merchant.latitude,
    longitude: merchant.longitude,
  };
  const googleMapsUrl = buildGoogleMapsUrl(dest, userOrigin);
  const wazeUrl = buildWazeUrl(dest);
  const appleMapsUrl = buildAppleMapsUrl(dest, userOrigin);

  return (
    <article className="rounded-panel border border-line-strong bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-control border border-line-subtle bg-subtle px-2 py-0.5 text-[11px] font-semibold text-ink-primary">
              {getCategoryLabel(merchant.category, locale)}
            </span>
            <span
              className={`rounded-control border px-2 py-0.5 text-[11px] font-semibold ${
                merchant.status === "active"
                  ? "border-status-success-border bg-status-success-bg text-status-success-ink"
                  : "border-status-warn-border bg-status-warn-bg text-status-warn-ink"
              }`}
            >
              {merchant.status === "active" ? t.activeBadge : t.inactiveBadge}
            </span>
          </div>
          <h2 className="mt-2 text-lg font-bold tracking-tight text-ink-primary">
            {merchant.name}
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            {merchant.address}, {merchant.city}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.closeDetail}
          className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-control border border-line-subtle text-ink-secondary hover:bg-subtle hover:text-ink-primary"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Structured facts */}
      <dl className="mt-4 space-y-2.5 border-t border-line-subtle pt-3 text-xs">
        {merchant.distanceKm !== null && (
          <div className="flex items-center justify-between gap-2">
            <dt className="font-semibold text-ink-secondary">{t.detailDistance}</dt>
            <dd className="font-bold text-ink-primary tabular-nums">
              {formatDistance(merchant.distanceKm)}
            </dd>
          </div>
        )}
        <div className="flex items-start gap-2">
          <ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
          <div>
            <dt className="font-semibold text-ink-secondary">{t.detailHours}</dt>
            <dd className="text-ink-primary">{merchant.operatingHours || "N/A"}</dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <PhoneIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
          <div>
            <dt className="font-semibold text-ink-secondary">{t.detailPhone}</dt>
            <dd className="text-ink-primary tabular-nums">
              {merchant.phone || "N/A"}
            </dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <CardIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
          <div>
            <dt className="font-semibold text-ink-secondary">{t.detailPayments}</dt>
            <dd className="text-ink-primary">{merchant.paymentMethods || "N/A"}</dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <PinPickIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
          <div>
            <dt className="font-semibold text-ink-secondary">{t.detailCoordinates}</dt>
            <dd className="font-mono text-[11px] text-ink-primary tabular-nums">
              {formatCoordinate(merchant.latitude)}, {formatCoordinate(merchant.longitude)}
            </dd>
          </div>
        </div>
        {Object.entries(merchant.extraFields || {}).map(([key, value]) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <dt className="font-semibold text-ink-secondary">{key}</dt>
            <dd className="text-ink-primary">{value || "-"}</dd>
          </div>
        ))}
      </dl>

      {/* In-app Route Preview */}
      <div className="mt-4 space-y-2.5 border-t border-line-subtle pt-3">
        {userOrigin ? (
          <>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onPreviewRoute}
                disabled={routeLoading}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-control border border-line-strong bg-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-surface disabled:opacity-60"
              >
                <RouteIcon className="h-4 w-4" />
                <span>{routeLoading ? t.loadingRoute : t.previewRouteBtn}</span>
              </button>
              {routePreview && (
                <button
                  type="button"
                  onClick={onClearRoute}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-line-strong px-3 text-xs font-semibold text-ink-secondary hover:bg-subtle hover:text-ink-primary"
                >
                  {t.clearRouteBtn}
                </button>
              )}
            </div>
            {routePreview && (
              <div className="rounded-control border border-line-strong bg-subtle p-3 text-xs">
                <div className="flex items-center justify-between gap-2 font-bold text-ink-primary tabular-nums">
                  <span>
                    {t.routeDistanceLabel}: {formatDistance(routePreview.distanceKm)}
                  </span>
                  {routePreview.durationMin !== null && (
                    <span>
                      {t.routeDurationLabel}: {routePreview.durationMin} min
                    </span>
                  )}
                </div>
                <p className="mt-1 text-ink-secondary">
                  {routePreview.isRoadRoute
                    ? t.routeRoadNote
                    : t.routeStraightLineNote}
                </p>
              </div>
            )}
          </>
        ) : (
          <p className="rounded-control border border-line-subtle bg-subtle px-3 py-2 text-xs text-ink-secondary">
            {t.routeNeedsOriginHint}
          </p>
        )}

        {/* External Navigation Handoff Links */}
        <div className="grid grid-cols-2 gap-2">
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control bg-brand-primary px-3 text-xs font-semibold text-brand-on-primary transition-colors hover:bg-brand-primary-hover"
          >
            <span>{t.openGoogleMaps}</span>
            <ExternalIcon className="h-3.5 w-3.5" />
          </a>
          <a
            href={wazeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-subtle"
          >
            <span>{t.openWaze}</span>
            <ExternalIcon className="h-3.5 w-3.5" />
          </a>
        </div>
        <a
          href={appleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-control border border-line-subtle bg-subtle px-3 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
        >
          <span>{t.openAppleMaps}</span>
          <ExternalIcon className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
}
