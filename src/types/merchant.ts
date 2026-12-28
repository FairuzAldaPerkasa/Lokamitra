export type MerchantStatus = "active" | "inactive";

export interface Merchant {
  id: string;
  name: string;
  category: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  operatingHours: string;
  phone: string;
  paymentMethods: string;
  status: MerchantStatus;
  extraFields: Record<string, string>;
}

export type DataSourceMode =
  | "DEFAULT_API"
  | "CUSTOM_API"
  | "FILE_UPLOAD"
  | "SAMPLE_FALLBACK";

export interface DataSourceConfig {
  mode: DataSourceMode;
  customApiUrl: string;
  activeLabel: string;
  writable: boolean;
  lastSyncedAt: string | null;
  extraColumns: string[];
}

export interface MerchantDatasetResponse {
  merchants: Merchant[];
  source: DataSourceConfig;
  defaultApiConfigured: boolean;
  warning?: string;
}

export interface ValidationIssue {
  rowIndex: number;
  excelRow: number;
  cellRef: string;
  merchantId: string;
  merchantName: string;
  field: string;
  invalidValue?: string;
  suggestion?: string | null;
  message: string;
  severity: "error" | "warning";
}

export interface DraftDiffSummary {
  addedRows: Merchant[];
  modifiedRows: Array<{
    before: Merchant;
    after: Merchant;
    changedFields: string[];
  }>;
  deletedRows: Merchant[];
  addedColumns: string[];
  removedColumns: string[];
  validationErrors: ValidationIssue[];
  isDirty: boolean;
}

export interface RoutePreview {
  merchantId: string;
  distanceKm: number;
  durationMin: number | null;
  isRoadRoute: boolean;
  coordinates: Array<[number, number]>;
}

export type LocaleCode = "id" | "en" | "zh" | "ja" | "ko";

export type ThemeMode = "light" | "dark";
