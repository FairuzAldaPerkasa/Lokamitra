import fs from "fs";
import path from "path";
import type { DataSourceConfig, Merchant } from "@/types/merchant";
import { SAMPLE_MERCHANTS } from "@/lib/sample-merchants";
import { normalizeCategoryOrKeepRaw } from "@/lib/categories";
import { recoverCoordinatePair } from "@/lib/sheet-adapter";

interface PersistedStore {
  config: DataSourceConfig;
  merchants: Merchant[];
}

const LOCAL_STORE_PATH = path.join(process.cwd(), ".data", "lokamitra-store.json");
const TMP_STORE_PATH = "/tmp/lokamitra-store.json";

declare global {
  // eslint-disable-next-line no-var
  var __lokamitraStore: PersistedStore | undefined;
}

function getDefaultStore(): PersistedStore {
  const defaultUrl = (process.env.DEFAULT_SHEET_API_URL || "").trim();
  return {
    config: {
      mode: defaultUrl ? "DEFAULT_API" : "SAMPLE_FALLBACK",
      customApiUrl: "",
      activeLabel: defaultUrl ? "Default Sheet API" : "Built-in Sample Dataset",
      writable: false,
      lastSyncedAt: null,
      extraColumns: [],
    },
    merchants: SAMPLE_MERCHANTS,
  };
}

function tryReadJson(filePath: string): PersistedStore | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as PersistedStore;
    if (parsed?.config && Array.isArray(parsed?.merchants)) {
      parsed.merchants = parsed.merchants.map((m) => {
        const coords = recoverCoordinatePair(m.latitude, m.longitude, m.city);
        return {
          ...m,
          category: normalizeCategoryOrKeepRaw(m.category),
          latitude: coords.latitude,
          longitude: coords.longitude,
        };
      });
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function tryWriteJson(filePath: string, store: PersistedStore): boolean {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(store, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

export function readServerStore(): PersistedStore {
  if (global.__lokamitraStore) {
    return global.__lokamitraStore;
  }
  const fromLocal = tryReadJson(LOCAL_STORE_PATH);
  if (fromLocal) {
    global.__lokamitraStore = fromLocal;
    return fromLocal;
  }
  const fromTmp = tryReadJson(TMP_STORE_PATH);
  if (fromTmp) {
    global.__lokamitraStore = fromTmp;
    return fromTmp;
  }
  const initial = getDefaultStore();
  global.__lokamitraStore = initial;
  return initial;
}

export function writeServerStore(nextStore: PersistedStore): PersistedStore {
  global.__lokamitraStore = nextStore;
  const wroteLocal = tryWriteJson(LOCAL_STORE_PATH, nextStore);
  if (!wroteLocal) {
    tryWriteJson(TMP_STORE_PATH, nextStore);
  }
  return nextStore;
}

export function getDefaultSheetApiUrl(): string {
  return (process.env.DEFAULT_SHEET_API_URL || "").trim();
}
