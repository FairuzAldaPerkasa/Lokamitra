import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  classifySheetUrl,
  fetchMerchantsFromSheetUrl,
  pushMerchantsToSheetUrl,
} from "@/lib/sheet-adapter";
import {
  getDefaultSheetApiUrl,
  readServerStore,
  writeServerStore,
} from "@/lib/server-store";
import { validateMerchants } from "@/lib/diff-checker";
import type { Merchant } from "@/types/merchant";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const action = String(body?.action || "");
    const store = readServerStore();
    const defaultApiUrl = getDefaultSheetApiUrl();

    if (action === "test") {
      const targetUrl = String(body?.url || "").trim();
      const classified = classifySheetUrl(targetUrl);
      if (!classified) {
        return NextResponse.json(
          { ok: false, error: "URL Sheet API tidak valid." },
          { status: 400 }
        );
      }
      const result = await fetchMerchantsFromSheetUrl(targetUrl);
      const issues = validateMerchants(result.merchants);
      return NextResponse.json({
        ok: true,
        count: result.merchants.length,
        writable: result.writable,
        kind: result.kind,
        extraColumns: result.extraColumns,
        errorCount: issues.filter((i) => i.severity === "error").length,
      });
    }

    if (action === "pull") {
      const rawUrl = String(body?.url || "").trim();
      const targetUrl =
        rawUrl ||
        (store.config.mode === "CUSTOM_API" && store.config.customApiUrl
          ? store.config.customApiUrl
          : defaultApiUrl);

      if (!targetUrl) {
        return NextResponse.json(
          { ok: false, error: "Tidak ada URL Sheet API yang aktif untuk ditarik." },
          { status: 400 }
        );
      }

      const fetched = await fetchMerchantsFromSheetUrl(targetUrl);
      const isCustom = Boolean(rawUrl) || store.config.mode === "CUSTOM_API";
      const nextStore = writeServerStore({
        config: {
          mode: isCustom ? "CUSTOM_API" : "DEFAULT_API",
          customApiUrl: isCustom ? targetUrl : "",
          activeLabel: isCustom ? "Custom Sheet API" : "Default Sheet API",
          writable: fetched.writable,
          lastSyncedAt: new Date().toISOString(),
          extraColumns: fetched.extraColumns,
        },
        merchants: fetched.merchants,
      });

      return NextResponse.json({
        ok: true,
        merchants: nextStore.merchants,
        source: nextStore.config,
      });
    }

    if (action === "push") {
      const merchants = Array.isArray(body?.merchants)
        ? (body.merchants as Merchant[])
        : null;
      const extraColumns = Array.isArray(body?.extraColumns)
        ? body.extraColumns.map((c: unknown) => String(c).trim()).filter(Boolean)
        : [];

      if (!merchants) {
        return NextResponse.json(
          { ok: false, error: "Data merchant tidak valid." },
          { status: 400 }
        );
      }

      const targetUrl =
        store.config.mode === "CUSTOM_API" && store.config.customApiUrl
          ? store.config.customApiUrl
          : store.config.mode === "DEFAULT_API" && defaultApiUrl
            ? defaultApiUrl
            : "";

      if (!targetUrl) {
        return NextResponse.json(
          {
            ok: false,
            error: "Tidak ada endpoint Sheet API yang dapat ditulis balik.",
          },
          { status: 400 }
        );
      }

      const pushed = await pushMerchantsToSheetUrl(
        targetUrl,
        merchants,
        extraColumns
      );

      const nextStore = writeServerStore({
        config: {
          ...store.config,
          writable: true,
          lastSyncedAt: new Date().toISOString(),
          extraColumns,
        },
        merchants,
      });

      return NextResponse.json({
        ok: true,
        pushedCount: pushed.count,
        message: pushed.message,
        merchants: nextStore.merchants,
        source: nextStore.config,
      });
    }

    return NextResponse.json(
      { ok: false, error: `Aksi tidak dikenali: ${action}` },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Terjadi kesalahan sinkronisasi.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
