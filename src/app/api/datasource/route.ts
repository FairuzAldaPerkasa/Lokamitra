import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  getDefaultSheetApiUrl,
  readServerStore,
  writeServerStore,
} from "@/lib/server-store";
import { fetchMerchantsFromSheetUrl } from "@/lib/sheet-adapter";
import { SAMPLE_MERCHANTS } from "@/lib/sample-merchants";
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

    if (action === "save_runtime") {
      const merchants = Array.isArray(body?.merchants)
        ? (body.merchants as Merchant[])
        : null;
      const extraColumns = Array.isArray(body?.extraColumns)
        ? body.extraColumns.map((c: unknown) => String(c).trim()).filter(Boolean)
        : [];
      const markAsFileUpload = Boolean(body?.markAsFileUpload);

      if (!merchants) {
        return NextResponse.json(
          { ok: false, error: "Payload merchants tidak valid." },
          { status: 400 }
        );
      }

      const nextStore = writeServerStore({
        config: {
          ...store.config,
          mode: markAsFileUpload ? "FILE_UPLOAD" : store.config.mode,
          activeLabel: markAsFileUpload
            ? "Uploaded Spreadsheet"
            : store.config.activeLabel,
          writable: markAsFileUpload ? false : store.config.writable,
          lastSyncedAt: new Date().toISOString(),
          extraColumns,
        },
        merchants,
      });

      return NextResponse.json({
        ok: true,
        merchants: nextStore.merchants,
        source: nextStore.config,
      });
    }

    if (action === "reset_default") {
      if (defaultApiUrl) {
        const fetched = await fetchMerchantsFromSheetUrl(defaultApiUrl);
        const nextStore = writeServerStore({
          config: {
            mode: "DEFAULT_API",
            customApiUrl: "",
            activeLabel: "Default Sheet API",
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

      const nextStore = writeServerStore({
        config: {
          mode: "SAMPLE_FALLBACK",
          customApiUrl: "",
          activeLabel: "Built-in Sample Dataset",
          writable: false,
          lastSyncedAt: new Date().toISOString(),
          extraColumns: [],
        },
        merchants: SAMPLE_MERCHANTS,
      });
      return NextResponse.json({
        ok: true,
        merchants: nextStore.merchants,
        source: nextStore.config,
      });
    }

    return NextResponse.json(
      { ok: false, error: `Aksi datasource tidak dikenali: ${action}` },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui sumber data.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
