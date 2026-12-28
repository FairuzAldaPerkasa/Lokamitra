import { NextResponse } from "next/server";
import {
  getDefaultSheetApiUrl,
  readServerStore,
  writeServerStore,
} from "@/lib/server-store";
import {
  classifySheetUrl,
  fetchMerchantsFromSheetUrl,
} from "@/lib/sheet-adapter";
import { SAMPLE_MERCHANTS } from "@/lib/sample-merchants";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const refresh = url.searchParams.get("refresh") === "1";

  const defaultApiUrl = getDefaultSheetApiUrl();
  const store = readServerStore();

  const effectiveUrl =
    store.config.mode === "CUSTOM_API" && store.config.customApiUrl
      ? store.config.customApiUrl
      : store.config.mode === "DEFAULT_API" && defaultApiUrl
        ? defaultApiUrl
        : store.config.mode === "SAMPLE_FALLBACK" && defaultApiUrl
          ? defaultApiUrl
          : "";

  if (
    effectiveUrl &&
    (refresh ||
      store.config.lastSyncedAt === null ||
      (store.config.mode === "SAMPLE_FALLBACK" && Boolean(defaultApiUrl)))
  ) {
    try {
      const fetched = await fetchMerchantsFromSheetUrl(effectiveUrl);
      const nextMode =
        store.config.mode === "CUSTOM_API" && store.config.customApiUrl
          ? "CUSTOM_API"
          : "DEFAULT_API";
      const nextStore = writeServerStore({
        config: {
          mode: nextMode,
          customApiUrl: nextMode === "CUSTOM_API" ? store.config.customApiUrl : "",
          activeLabel:
            nextMode === "CUSTOM_API"
              ? "Custom Sheet API"
              : "Default Sheet API",
          writable: fetched.writable,
          lastSyncedAt: new Date().toISOString(),
          extraColumns: fetched.extraColumns,
        },
        merchants: fetched.merchants,
      });
      return NextResponse.json({
        merchants: nextStore.merchants,
        source: nextStore.config,
        defaultApiConfigured: Boolean(defaultApiUrl),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to fetch Sheet API.";
      const fallbackMerchants =
        store.merchants.length > 0 ? store.merchants : SAMPLE_MERCHANTS;
      return NextResponse.json({
        merchants: fallbackMerchants,
        source: store.config,
        defaultApiConfigured: Boolean(defaultApiUrl),
        warning: message,
      });
    }
  }

  const classifiedDefault = defaultApiUrl ? classifySheetUrl(defaultApiUrl) : null;
  const responseConfig =
    store.config.mode === "DEFAULT_API" && !defaultApiUrl
      ? {
          ...store.config,
          mode: "SAMPLE_FALLBACK" as const,
          activeLabel: "Built-in Sample Dataset",
          writable: false,
        }
      : store.config.mode === "DEFAULT_API" && classifiedDefault
        ? {
            ...store.config,
            writable: classifiedDefault.writable,
          }
        : store.config;

  return NextResponse.json({
    merchants: store.merchants,
    source: responseConfig,
    defaultApiConfigured: Boolean(defaultApiUrl),
  });
}
