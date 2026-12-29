import type { LocaleCode, Merchant, MerchantStatus } from "@/types/merchant";
import {
  getCategoryLabel,
  normalizeCategoryOrKeepRaw,
} from "@/lib/categories";

export const STANDARD_HEADERS = [
  "id",
  "nama_merchant",
  "kategori",
  "alamat",
  "kota",
  "latitude",
  "longitude",
  "jam_buka",
  "telepon",
  "metode_pembayaran",
  "status",
] as const;

const HEADER_ALIAS_MAP: Record<string, keyof Omit<Merchant, "extraFields">> = {
  id: "id",
  merchant_id: "id",
  kode: "id",
  nama_merchant: "name",
  nama: "name",
  name: "name",
  merchant_name: "name",
  kategori: "category",
  category: "category",
  jenis: "category",
  alamat: "address",
  address: "address",
  kota: "city",
  city: "city",
  latitude: "latitude",
  lat: "latitude",
  longitude: "longitude",
  lng: "longitude",
  lon: "longitude",
  long: "longitude",
  jam_buka: "operatingHours",
  jam_operasional: "operatingHours",
  hours: "operatingHours",
  operatinghours: "operatingHours",
  operating_hours: "operatingHours",
  telepon: "phone",
  telp: "phone",
  phone: "phone",
  metode_pembayaran: "paymentMethods",
  pembayaran: "paymentMethods",
  payments: "paymentMethods",
  paymentmethods: "paymentMethods",
  payment_methods: "paymentMethods",
  status: "status",
};

export interface ClassifiedSheetUrl {
  originalUrl: string;
  fetchUrl: string;
  kind: "apps_script" | "google_sheet_csv" | "json_api";
  writable: boolean;
}

export function classifySheetUrl(rawUrl: string): ClassifiedSheetUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  if (
    parsed.hostname.includes("script.google.com") ||
    parsed.hostname.includes("script.googleusercontent.com")
  ) {
    return {
      originalUrl: trimmed,
      fetchUrl: trimmed,
      kind: "apps_script",
      writable: true,
    };
  }

  if (parsed.hostname.includes("docs.google.com") && parsed.pathname.includes("/spreadsheets/d/")) {
    const idMatch = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (idMatch?.[1]) {
      const sheetId = idMatch[1];
      const gidMatch =
        parsed.searchParams.get("gid") ||
        (parsed.hash.match(/gid=([0-9]+)/)?.[1] ?? "0");
      return {
        originalUrl: trimmed,
        fetchUrl: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gidMatch}`,
        kind: "google_sheet_csv",
        writable: false,
      };
    }
  }

  return {
    originalUrl: trimmed,
    fetchUrl: trimmed,
    kind: "json_api",
    writable: true,
  };
}

function normalizeStatus(raw: string): MerchantStatus {
  const val = raw.trim().toLowerCase();
  if (val === "inactive" || val === "nonaktif" || val === "tutup" || val === "0" || val === "false") {
    return "inactive";
  }
  return "active";
}

const CITY_LAT_HINTS: Record<string, number> = {
  kupang: -10.18,
  padang: -0.92,
  bukittinggi: -0.31,
  pekanbaru: 0.51,
  tanjungpinang: 0.92,
  pontianak: -0.036,
  singkawang: 0.91,
  samarinda: -0.49,
  bontang: 0.13,
  "nusantara (ikn)": -0.97,
  gorontalo: 0.54,
  palu: -0.91,
  ternate: 0.79,
  sorong: -0.88,
  manokwari: -0.86,
};

function parseNumber(raw: unknown): number {
  if (typeof raw === "number") return raw;
  let cleaned = String(raw ?? "").trim();
  if (!cleaned) return Number.NaN;
  // Handle Indonesian formatted thousands + decimal e.g. "-6.224,45" or "106,8224"
  if (cleaned.includes(",") && cleaned.includes(".")) {
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    cleaned = cleaned.replace(",", ".");
  }
  return Number.parseFloat(cleaned);
}

/**
 * Recovers coordinates whose decimal dot "." was stripped into a large integer
 * when pasted into a Google Sheet configured with Indonesian locale
 * (e.g. -6.224412 -> -6224412, -6.19518 -> -619518, 106.99256 -> 10699256).
 */
export function recoverCoordinatePair(
  rawLat: number,
  rawLng: number,
  city = ""
): { latitude: number; longitude: number } {
  let longitude = rawLng;
  if (Number.isFinite(rawLng) && Math.abs(rawLng) > 180) {
    const sign = rawLng < 0 ? -1 : 1;
    const digits = String(Math.round(Math.abs(rawLng)));
    if (digits.length >= 3) {
      const prefix3 = Number(digits.slice(0, 3));
      const intDigits = prefix3 >= 100 && prefix3 <= 180 ? 3 : 2;
      const candidate =
        sign * Number(`${digits.slice(0, intDigits)}.${digits.slice(intDigits)}`);
      if (Math.abs(candidate) <= 180) {
        longitude = candidate;
      }
    }
  }

  let latitude = rawLat;
  if (Number.isFinite(rawLat) && Math.abs(rawLat) > 90) {
    const sign = rawLat < 0 ? -1 : 1;
    const absInt = Math.round(Math.abs(rawLat));
    const digits = String(absInt);
    const cityKey = city.trim().toLowerCase();
    const hint = CITY_LAT_HINTS[cityKey];

    if (hint !== undefined) {
      let best = latitude;
      let bestDiff = Infinity;
      for (const exp of [7, 6, 5, 4, 3, 2, 1]) {
        const cand = (sign * absInt) / Math.pow(10, exp);
        if (Math.abs(cand) <= 90) {
          const diff = Math.abs(cand - hint);
          if (diff < bestDiff) {
            bestDiff = diff;
            best = cand;
          }
        }
      }
      latitude = Number(best.toFixed(6));
    } else if (
      sign < 0 &&
      digits.startsWith("10") &&
      longitude >= 122.5 &&
      longitude <= 125.5
    ) {
      const cand = sign * Number(`${digits.slice(0, 2)}.${digits.slice(2)}`);
      if (Math.abs(cand) <= 90) latitude = cand;
    } else if (digits.length >= 2) {
      const cand = sign * Number(`${digits.slice(0, 1)}.${digits.slice(1)}`);
      if (Math.abs(cand) <= 90) latitude = cand;
    }
  }

  return { latitude, longitude };
}

export function normalizeRowsToMerchants(rows: Array<Record<string, unknown>>): {
  merchants: Merchant[];
  extraColumns: string[];
} {
  const extraColSet = new Set<string>();
  const merchants: Merchant[] = [];

  rows.forEach((rawRow, idx) => {
    const values = Object.values(rawRow);
    const allEmpty = values.every((v) => String(v ?? "").trim() === "");
    if (allEmpty) return;

    const merchant: Merchant = {
      id: "",
      name: "",
      category: "",
      address: "",
      city: "",
      latitude: Number.NaN,
      longitude: Number.NaN,
      operatingHours: "",
      phone: "",
      paymentMethods: "",
      status: "active",
      extraFields: {},
    };

    for (const [origKey, rawVal] of Object.entries(rawRow)) {
      const cleanKey = origKey.trim();
      if (!cleanKey) continue;
      const mapped = HEADER_ALIAS_MAP[cleanKey.toLowerCase()];
      const strVal = rawVal === null || rawVal === undefined ? "" : String(rawVal).trim();

      if (mapped === "latitude") {
        merchant.latitude = parseNumber(rawVal);
      } else if (mapped === "longitude") {
        merchant.longitude = parseNumber(rawVal);
      } else if (mapped === "status") {
        merchant.status = normalizeStatus(strVal);
      } else if (mapped === "category") {
        merchant.category = normalizeCategoryOrKeepRaw(strVal);
      } else if (mapped) {
        merchant[mapped] = strVal;
      } else {
        extraColSet.add(cleanKey);
        merchant.extraFields[cleanKey] = strVal;
      }
    }

    if (!merchant.id) {
      merchant.id = `ROW-${String(idx + 1).padStart(3, "0")}`;
    }

    const recovered = recoverCoordinatePair(
      merchant.latitude,
      merchant.longitude,
      merchant.city
    );
    merchant.latitude = recovered.latitude;
    merchant.longitude = recovered.longitude;

    merchants.push(merchant);
  });

  return {
    merchants,
    extraColumns: Array.from(extraColSet),
  };
}

export function merchantToFlatRow(
  merchant: Merchant,
  extraColumns: string[],
  locale: LocaleCode = "id"
): Record<string, string | number> {
  const row: Record<string, string | number> = {
    id: merchant.id,
    nama_merchant: merchant.name,
    kategori: getCategoryLabel(merchant.category, locale),
    alamat: merchant.address,
    kota: merchant.city,
    latitude: merchant.latitude,
    longitude: merchant.longitude,
    jam_buka: merchant.operatingHours,
    telepon: merchant.phone,
    metode_pembayaran: merchant.paymentMethods,
    status: merchant.status,
  };

  for (const col of extraColumns) {
    row[col] = merchant.extraFields?.[col] ?? "";
  }
  return row;
}

export function parseCsvText(csvText: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = "";
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      current.push(field);
      field = "";
    } else if (ch === "\r" && next === "\n") {
      current.push(field);
      rows.push(current);
      current = [];
      field = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      current.push(field);
      rows.push(current);
      current = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || current.length > 0) {
    current.push(field);
    rows.push(current);
  }

  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  const records: Array<Record<string, string>> = [];

  for (let r = 1; r < rows.length; r += 1) {
    const values = rows[r];
    if (values.every((v) => v.trim() === "")) continue;
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (!header) return;
      record[header] = values[idx] ?? "";
    });
    records.push(record);
  }
  return records;
}

export async function fetchMerchantsFromSheetUrl(url: string): Promise<{
  merchants: Merchant[];
  extraColumns: string[];
  writable: boolean;
  kind: ClassifiedSheetUrl["kind"];
}> {
  const classified = classifySheetUrl(url);
  if (!classified) {
    throw new Error("URL Sheet API tidak valid. Gunakan URL http:// atau https://.");
  }

  const response = await fetch(classified.fetchUrl, {
    method: "GET",
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    throw new Error(`Sumber Sheet mengembalikan status HTTP ${response.status}.`);
  }

  const rawText = await response.text();
  if (classified.kind === "google_sheet_csv" || !rawText.trim().startsWith("{") && !rawText.trim().startsWith("[")) {
    const csvRows = parseCsvText(rawText);
    const normalized = normalizeRowsToMerchants(csvRows);
    return {
      ...normalized,
      writable: classified.writable,
      kind: classified.kind,
    };
  }

  const parsed = JSON.parse(rawText);
  const rowsArray = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.data)
      ? parsed.data
      : Array.isArray(parsed?.merchants)
        ? parsed.merchants
        : Array.isArray(parsed?.rows)
          ? parsed.rows
          : null;

  if (!rowsArray) {
    throw new Error("Format respons JSON harus berupa array atau objek dengan properti data/merchants.");
  }

  const normalized = normalizeRowsToMerchants(rowsArray as Array<Record<string, unknown>>);
  return {
    ...normalized,
    writable: classified.writable,
    kind: classified.kind,
  };
}

export async function pushMerchantsToSheetUrl(
  url: string,
  merchants: Merchant[],
  extraColumns: string[]
): Promise<{ message: string; count: number }> {
  const classified = classifySheetUrl(url);
  if (!classified) {
    throw new Error("URL Sheet API tidak valid.");
  }
  if (!classified.writable) {
    throw new Error(
      "URL Google Sheet publik bersifat read-only. Gunakan Apps Script Web App (.../exec) untuk fitur tulis balik (Opsi B)."
    );
  }

  const payload = {
    action: "replace_all",
    headers: [...STANDARD_HEADERS, ...extraColumns],
    data: merchants.map((m) => merchantToFlatRow(m, extraColumns)),
  };

  const response = await fetch(classified.originalUrl, {
    method: "POST",
    redirect: "follow",
    headers: {
      "Content-Type": "text/plain;charset=utf-8",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    throw new Error(`Push ke Sheet API gagal dengan status HTTP ${response.status}.`);
  }

  const text = await response.text();
  try {
    const json = JSON.parse(text);
    if (json?.ok === false || json?.error) {
      throw new Error(String(json.error || "Apps Script menolak payload."));
    }
    return {
      message: String(json?.message || "Sinkronisasi tulis balik berhasil."),
      count: Number(json?.count ?? merchants.length),
    };
  } catch (err) {
    if (err instanceof SyntaxError) {
      return {
        message: "Data berhasil dikirim ke endpoint Sheet API.",
        count: merchants.length,
      };
    }
    throw err;
  }
}

export const APPS_SCRIPT_TEMPLATE = `/**
 * LokaMitra Two-Way Google Sheet API (Apps Script Web App)
 * Paste into Google Sheets -> Extensions -> Apps Script -> Code.gs
 * Deploy as Web App: Execute as "Me", Who has access "Anyone"
 */
var DEFAULT_HEADERS = [
  "id",
  "nama_merchant",
  "kategori",
  "alamat",
  "kota",
  "latitude",
  "longitude",
  "jam_buka",
  "telepon",
  "metode_pembayaran",
  "status"
];

function getTargetSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheets()[0];
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, DEFAULT_HEADERS.length).setValues([DEFAULT_HEADERS]);
  }
  return sheet;
}

function doGet() {
  var sheet = getTargetSheet_();
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return jsonResponse_({ ok: true, data: [] });
  }
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row.join("").trim() === "") continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      if (!headers[j]) continue;
      obj[headers[j]] = row[j];
    }
    rows.push(obj);
  }
  return jsonResponse_({ ok: true, data: rows });
}

function doPost(e) {
  try {
    var payload = JSON.parse((e.postData && e.postData.contents) || "{}");
    var action = payload.action || "replace_all";
    var sheet = getTargetSheet_();

    if (action === "replace_all") {
      var data = Array.isArray(payload.data) ? payload.data : [];
      var headers = Array.isArray(payload.headers) && payload.headers.length > 0
        ? payload.headers
        : DEFAULT_HEADERS;
      sheet.clearContents();
      var matrix = [headers];
      for (var i = 0; i < data.length; i++) {
        var item = data[i];
        matrix.push(headers.map(function (h) {
          return item[h] !== undefined && item[h] !== null ? item[h] : "";
        }));
      }
      sheet.getRange(1, 1, matrix.length, headers.length).setValues(matrix);
      return jsonResponse_({ ok: true, message: "Sheet updated", count: data.length });
    }

    return jsonResponse_({ ok: false, error: "Unsupported action: " + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function jsonResponse_(body) {
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
