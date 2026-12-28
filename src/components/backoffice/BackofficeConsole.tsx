"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type {
  DataSourceConfig,
  Merchant,
  ValidationIssue,
} from "@/types/merchant";
import { useAppPreferences } from "@/context/AppPreferencesContext";
import { computeDraftDiff } from "@/lib/diff-checker";
import {
  downloadTemplateFile,
  exportMerchantsFile,
  parseSpreadsheetFile,
} from "@/lib/spreadsheet-io";
import { APPS_SCRIPT_TEMPLATE, STANDARD_HEADERS } from "@/lib/sheet-adapter";
import {
  getCategoryLabel,
  getCategoryListboxOptions,
  resolveCategoryCode,
} from "@/lib/categories";
import { LokaMitraLogo } from "@/components/LokaMitraLogo";
import { HeaderControls } from "@/components/HeaderControls";
import { Listbox } from "@/components/ui/Listbox";
import { AdminLoginCard } from "@/components/backoffice/AdminLoginCard";
import { MerchantFormModal } from "@/components/backoffice/MerchantFormModal";
import { UnsavedChangesBar } from "@/components/backoffice/UnsavedChangesBar";
import { DoubleCheckModal } from "@/components/backoffice/DoubleCheckModal";
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  EditIcon,
  LogoutIcon,
  PlusIcon,
  SearchIcon,
  SyncIcon,
  TrashIcon,
  UploadIcon,
  WarningIcon,
} from "@/components/Icons";

type BoTab = "merchants" | "datasource" | "guide";
type ImportMode = "replace" | "upsert";

interface UploadInspection {
  fileName: string;
  merchants: Merchant[];
  extraColumns: string[];
  issues: ValidationIssue[];
}

export function BackofficeConsole() {
  const router = useRouter();
  const { locale, t } = useAppPreferences();

  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  const [activeTab, setActiveTab] = useState<BoTab>("merchants");
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [defaultApiConfigured, setDefaultApiConfigured] = useState(false);
  const [source, setSource] = useState<DataSourceConfig | null>(null);

  // Baseline vs staging draft for Option B + safety double check
  const [baselineMerchants, setBaselineMerchants] = useState<Merchant[]>([]);
  const [draftMerchants, setDraftMerchants] = useState<Merchant[]>([]);
  const [baselineColumns, setBaselineColumns] = useState<string[]>([]);
  const [draftColumns, setDraftColumns] = useState<string[]>([]);

  // Filters & table pagination (50 rows per page for thousands-row scalability)
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "active" | "inactive">("ALL");
  const [tablePage, setTablePage] = useState(1);
  const ROWS_PER_PAGE = 50;

  // Modals & forms
  const [editingMerchant, setEditingMerchant] = useState<Merchant | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [addColOpen, setAddColOpen] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColError, setNewColError] = useState<string | null>(null);

  // Feedback banner
  const [toastMsg, setToastMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [pendingAction, setPendingAction] = useState<null | (() => void)>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [exportIssues, setExportIssues] = useState<ValidationIssue[]>([]);

  // Data source tab state
  const [customApiUrl, setCustomApiUrl] = useState("");
  const [apiBusy, setApiBusy] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [uploadInspection, setUploadInspection] = useState<UploadInspection | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>("replace");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Guide tab state
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedHeaders, setCopiedHeaders] = useState(false);
  const [showScriptCode, setShowScriptCode] = useState(false);

  const loadDataset = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const response = await fetch("/api/merchants", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const rows = Array.isArray(data.merchants) ? (data.merchants as Merchant[]) : [];
      const extraCols = Array.isArray(data.source?.extraColumns)
        ? (data.source.extraColumns as string[])
        : [];
      setBaselineMerchants(rows);
      setDraftMerchants(rows);
      setBaselineColumns(extraCols);
      setDraftColumns(extraCols);
      setSource(data.source ?? null);
      setCustomApiUrl(data.source?.customApiUrl ?? "");
      setDefaultApiConfigured(Boolean(data.defaultApiConfigured));
    } catch (err) {
      setDataError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        const json = await res.json();
        setAuthenticated(Boolean(json.authenticated));
      } catch {
        setAuthenticated(false);
      } finally {
        setAuthChecking(false);
      }
    }
    checkAuth();
  }, []);

  useEffect(() => {
    if (authenticated) {
      loadDataset();
    }
  }, [authenticated, loadDataset]);

  const diff = useMemo(
    () =>
      computeDraftDiff(
        baselineMerchants,
        draftMerchants,
        baselineColumns,
        draftColumns,
        locale
      ),
    [baselineMerchants, draftMerchants, baselineColumns, draftColumns, locale]
  );

  // Browser refresh / tab-close guard when unsaved modifications exist
  useEffect(() => {
    if (!diff.isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [diff.isDirty]);

  const categoryFilterOptions = useMemo(
    () => [
      { value: "ALL", label: t.allCategories },
      ...getCategoryListboxOptions(locale),
    ],
    [locale, t.allCategories]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return draftMerchants.filter((m) => {
      const mCat = resolveCategoryCode(m.category) ?? m.category;
      if (categoryFilter !== "ALL" && mCat !== categoryFilter) return false;
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (!q) return true;
      const localizedCat = getCategoryLabel(m.category, locale).toLowerCase();
      return (
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.city.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q) ||
        localizedCat.includes(q)
      );
    });
  }, [draftMerchants, searchQuery, categoryFilter, statusFilter, locale]);

  useEffect(() => {
    setTablePage(1);
  }, [searchQuery, categoryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / ROWS_PER_PAGE));
  const safePage = Math.min(tablePage, totalPages);
  const pagedRows = useMemo(
    () =>
      filteredRows.slice(
        (safePage - 1) * ROWS_PER_PAGE,
        safePage * ROWS_PER_PAGE
      ),
    [filteredRows, safePage]
  );

  const canPushSheet = Boolean(source?.writable);

  const showToast = (kind: "success" | "error", text: string) => {
    setToastMsg({ kind, text });
    setTimeout(() => setToastMsg(null), 5000);
  };

  const guardAction = (action: () => void) => {
    if (diff.isDirty) {
      setModalError(null);
      setPendingAction(() => action);
      return;
    }
    action();
  };

  const handleSaveDraft = async (afterSuccess?: () => void) => {
    if (diff.validationErrors.length > 0) {
      setModalError(diff.validationErrors[0].message);
      return;
    }
    setSavingDraft(true);
    setModalError(null);
    try {
      if (canPushSheet) {
        const res = await fetch("/api/sheets/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "push",
            merchants: draftMerchants,
            extraColumns: draftColumns,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        setBaselineMerchants(draftMerchants);
        setBaselineColumns(draftColumns);
        setSource(json.source ?? source);
        showToast("success", t.saveSuccessPushed);
      } else {
        const res = await fetch("/api/datasource", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save_runtime",
            merchants: draftMerchants,
            extraColumns: draftColumns,
            markAsFileUpload: source?.mode === "SAMPLE_FALLBACK" ? true : source?.mode === "FILE_UPLOAD",
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        setBaselineMerchants(draftMerchants);
        setBaselineColumns(draftColumns);
        setSource(json.source ?? source);
        showToast("success", t.saveSuccessRuntime);
      }
      setPendingAction(null);
      if (afterSuccess) afterSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Save failed";
      setModalError(`${t.doubleCheckPushError}${msg}`);
      showToast("error", `${t.doubleCheckPushError}${msg}`);
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDiscardDraft = (afterDiscard?: () => void) => {
    setDraftMerchants(baselineMerchants);
    setDraftColumns(baselineColumns);
    setPendingAction(null);
    setModalError(null);
    showToast("success", t.discardSuccess);
    if (afterDiscard) afterDiscard();
  };

  const handleDownloadModified = (
    format: "xlsx" | "csv",
    prefix = "lokamitra-modified"
  ) => {
    const issues = exportMerchantsFile(
      draftMerchants,
      draftColumns,
      format,
      prefix,
      locale
    );
    setExportIssues(issues);
    if (issues.length > 0) {
      setActiveTab("merchants");
      showToast("error", issues[0].message);
    }
  };

  const handleUpsertMerchantForm = (merchant: Merchant) => {
    setDraftMerchants((prev) => {
      const exists = prev.some((m) => m.id === merchant.id);
      if (exists) {
        return prev.map((m) => (m.id === merchant.id ? merchant : m));
      }
      return [merchant, ...prev];
    });
    setFormModalOpen(false);
    setEditingMerchant(null);
  };

  const handleAddCustomColumn = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = newColName.trim().replace(/\s+/g, "_");
    const lowerReserved = new Set<string>(STANDARD_HEADERS);
    if (
      !clean ||
      lowerReserved.has(clean.toLowerCase()) ||
      draftColumns.some((c) => c.toLowerCase() === clean.toLowerCase())
    ) {
      setNewColError(t.boExtraColError);
      return;
    }
    setDraftColumns((prev) => [...prev, clean]);
    setNewColName("");
    setNewColError(null);
    setAddColOpen(false);
  };

  const handleRemoveCustomColumn = (col: string) => {
    setDraftColumns((prev) => prev.filter((c) => c !== col));
  };

  const handleLogout = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setAuthenticated(false);
  };

  const handleTestCustomApi = async () => {
    setApiBusy(true);
    setApiTestResult(null);
    try {
      const res = await fetch("/api/sheets/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", url: customApiUrl }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setApiTestResult({
        kind: "ok",
        text: `OK: ${json.count} rows, ${json.writable ? t.dsWritableYes : t.dsWritableNo}${
          json.errorCount > 0 ? ` (${json.errorCount} validation errors)` : ""
        }`,
      });
    } catch (err) {
      setApiTestResult({
        kind: "error",
        text: err instanceof Error ? err.message : "Test failed",
      });
    } finally {
      setApiBusy(false);
    }
  };

  const handlePullAndActivateApi = async (useActiveDefault = false) => {
    setApiBusy(true);
    setApiTestResult(null);
    try {
      const res = await fetch("/api/sheets/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "pull",
          url: useActiveDefault ? "" : customApiUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const rows = json.merchants as Merchant[];
      const extraCols = (json.source?.extraColumns ?? []) as string[];
      setBaselineMerchants(rows);
      setDraftMerchants(rows);
      setBaselineColumns(extraCols);
      setDraftColumns(extraCols);
      setSource(json.source ?? null);
      setApiTestResult({ kind: "ok", text: t.syncSuccessPull });
      showToast("success", t.syncSuccessPull);
    } catch (err) {
      setApiTestResult({
        kind: "error",
        text: err instanceof Error ? err.message : "Pull failed",
      });
    } finally {
      setApiBusy(false);
    }
  };

  const handleResetToDefault = async () => {
    setApiBusy(true);
    setApiTestResult(null);
    try {
      const res = await fetch("/api/datasource", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_default" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setBaselineMerchants(json.merchants);
      setDraftMerchants(json.merchants);
      setBaselineColumns(json.source?.extraColumns ?? []);
      setDraftColumns(json.source?.extraColumns ?? []);
      setSource(json.source);
      setCustomApiUrl("");
      showToast("success", t.syncSuccessPull);
    } catch (err) {
      setApiTestResult({
        kind: "error",
        text: err instanceof Error ? err.message : "Reset failed",
      });
    } finally {
      setApiBusy(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setUploadError(null);
    setUploadInspection(null);
    if (!file) return;
    try {
      const result = await parseSpreadsheetFile(file, locale);
      setUploadInspection(result);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to parse file");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleApplyUploadToDraft = () => {
    if (!uploadInspection) return;
    const mergedCols = Array.from(
      new Set([...draftColumns, ...uploadInspection.extraColumns])
    );
    if (importMode === "replace") {
      setDraftMerchants(uploadInspection.merchants);
      setDraftColumns(uploadInspection.extraColumns);
    } else {
      const map = new Map(draftMerchants.map((m) => [m.id, m]));
      uploadInspection.merchants.forEach((incoming) => {
        map.set(incoming.id, incoming);
      });
      setDraftMerchants(Array.from(map.values()));
      setDraftColumns(mergedCols);
    }
    setUploadInspection(null);
    setActiveTab("merchants");
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyHeaders = async () => {
    try {
      await navigator.clipboard.writeText(STANDARD_HEADERS.join("\t"));
      setCopiedHeaders(true);
      setTimeout(() => setCopiedHeaders(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const localizedSourceLabel = useMemo(() => {
    if (!source) return "-";
    if (source.mode === "DEFAULT_API") return t.sourceDefaultApiBadge;
    if (source.mode === "CUSTOM_API") return t.sourceCustomApiBadge;
    if (source.mode === "FILE_UPLOAD") return t.sourceFileUploadBadge;
    return t.sourceSampleBadge;
  }, [source, t]);

  if (authChecking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas text-sm font-medium text-ink-secondary">
        Checking session...
      </div>
    );
  }

  if (!authenticated) {
    return <AdminLoginCard onSuccess={() => setAuthenticated(true)} />;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      {/* Header */}
      <header className="sticky top-0 z-30 flex h-[62px] items-center justify-between gap-3 border-b-2 border-[#FFB700] bg-[#003D79] px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => guardAction(() => router.push("/"))}
            className="shrink-0 focus-visible:outline-[#FFB700]"
            aria-label={t.navFrontoffice}
          >
            <LokaMitraLogo onDarkHeader />
          </button>
          <span className="hidden h-5 w-px bg-white/25 md:block" aria-hidden="true" />
          <span className="hidden truncate text-xs font-semibold text-white/90 md:block">
            {t.navBackoffice}
          </span>
        </div>

        <nav className="flex items-center gap-2" aria-label={t.navBackoffice}>
          <button
            type="button"
            onClick={() => guardAction(() => router.push("/"))}
            className="inline-flex min-h-[40px] items-center rounded-control border border-[#6B8DB8] bg-[#10305C] px-2.5 text-xs font-semibold text-white hover:bg-[#173E73] sm:px-3.5 sm:text-sm"
          >
            {t.navFrontoffice}
          </button>
          <HeaderControls onDarkHeader />
          <button
            type="button"
            onClick={() => guardAction(handleLogout)}
            aria-label={t.logoutBtn}
            title={t.logoutBtn}
            className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-control border border-[#6B8DB8] bg-[#10305C] text-white hover:bg-[#173E73]"
          >
            <LogoutIcon className="h-4 w-4" />
          </button>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6">
        {/* Heading & Source Status */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
              {t.boHeading}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">{t.boSubheading}</p>
          </div>
          {source && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-control border border-line-strong bg-surface px-2.5 py-1.5 font-semibold text-ink-primary">
                {localizedSourceLabel}
              </span>
              <span
                className={`rounded-control border px-2.5 py-1.5 font-semibold ${
                  source.writable
                    ? "border-status-success-border bg-status-success-bg text-status-success-ink"
                    : "border-status-warn-border bg-status-warn-bg text-status-warn-ink"
                }`}
              >
                {source.writable ? t.dsWritableYes : t.dsWritableNo}
              </span>
            </div>
          )}
        </div>

        {/* Feedback Toast Banner */}
        {toastMsg && (
          <div
            role="status"
            className={`mt-4 flex items-center justify-between gap-2 rounded-control border px-4 py-3 text-sm font-medium ${
              toastMsg.kind === "success"
                ? "border-status-success-border bg-status-success-bg text-status-success-ink"
                : "border-status-danger-border bg-status-danger-bg text-status-danger-ink"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {toastMsg.kind === "success" ? (
                <CheckIcon className="h-4 w-4 shrink-0" />
              ) : (
                <WarningIcon className="h-4 w-4 shrink-0" />
              )}
              <span>{toastMsg.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              aria-label="Close message"
              className="rounded-control p-1 hover:bg-black/10"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ARIA Tabs */}
        <div
          role="tablist"
          aria-label={t.boHeading}
          className="mt-5 flex gap-1 overflow-x-auto border-b border-line-subtle pb-px"
        >
          {(
            [
              { id: "merchants", label: t.tabMerchants },
              { id: "datasource", label: t.tabDataSource },
              { id: "guide", label: t.tabGuide },
            ] as Array<{ id: BoTab; label: string }>
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] shrink-0 rounded-t-control border border-b-0 px-4 text-sm font-semibold transition-colors ${
                  selected
                    ? "border-line-strong bg-surface text-ink-primary"
                    : "border-transparent bg-transparent text-ink-secondary hover:bg-subtle hover:text-ink-primary"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Merchant Management */}
        {activeTab === "merchants" && (
          <section className="mt-4 space-y-4" role="tabpanel">
            {/* Toolbar */}
            <div className="flex flex-col gap-3 rounded-panel border border-line-subtle bg-surface p-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="search"
                    aria-label={t.boSearchPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.boSearchPlaceholder}
                    className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted"
                  />
                </div>
                <Listbox<string>
                  ariaLabel={t.categoryLabel}
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={categoryFilterOptions}
                  className="sm:w-[205px]"
                />
                <Listbox<"ALL" | "active" | "inactive">
                  ariaLabel={t.boStatusLabel}
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: "ALL", label: t.boAllStatuses },
                    { value: "active", label: t.activeBadge },
                    { value: "inactive", label: t.inactiveBadge },
                  ]}
                  className="sm:w-[155px]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddColOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary hover:bg-subtle"
                >
                  <PlusIcon className="h-4 w-4" />
                  <span>{t.boAddColumn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMerchant(null);
                    setFormModalOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-brand-primary px-3.5 text-xs font-bold text-brand-on-primary hover:bg-brand-primary-hover"
                >
                  <PlusIcon className="h-4 w-4" />
                  <span>{t.boAddMerchant}</span>
                </button>
              </div>
            </div>

            {/* Template & Export Row */}
            <div className="flex flex-col gap-2.5 rounded-panel border border-line-subtle bg-surface px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
              <span className="font-semibold text-ink-secondary tabular-nums">
                {filteredRows.length} / {draftMerchants.length} {t.merchantCount}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-ink-muted">
                    {t.boTemplateGroupLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadTemplateFile("xlsx", locale)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-control border border-line-subtle bg-canvas px-2.5 font-semibold text-ink-primary hover:border-line-strong hover:bg-subtle"
                  >
                    <DownloadIcon className="h-3.5 w-3.5" />
                    <span>{t.boDownloadTemplateXlsx}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTemplateFile("csv", locale)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-control border border-line-subtle bg-canvas px-2.5 font-semibold text-ink-primary hover:border-line-strong hover:bg-subtle"
                  >
                    <DownloadIcon className="h-3.5 w-3.5" />
                    <span>{t.boDownloadTemplateCsv}</span>
                  </button>
                </div>

                <span className="hidden h-5 w-px bg-line-subtle sm:block" aria-hidden="true" />

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-ink-muted">
                    {t.boExportGroupLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadModified("xlsx", "lokamitra-merchants")
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-control border border-line-strong bg-subtle px-2.5 font-semibold text-ink-primary hover:bg-surface"
                  >
                    <DownloadIcon className="h-3.5 w-3.5" />
                    <span>{t.boExportXlsx}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadModified("csv", "lokamitra-merchants")
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-control border border-line-strong bg-subtle px-2.5 font-semibold text-ink-primary hover:bg-surface"
                  >
                    <DownloadIcon className="h-3.5 w-3.5" />
                    <span>{t.boExportCsv}</span>
                  </button>
                </div>
              </div>
            </div>

            {(diff.validationErrors.length > 0 || exportIssues.length > 0) && (
              <div
                role="alert"
                className="space-y-2 rounded-panel border border-status-danger-border bg-status-danger-bg p-4 text-xs text-status-danger-ink"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">{t.dsUploadIssuesHeading}</p>
                  {exportIssues.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExportIssues([])}
                      aria-label="Close validation errors"
                      className="rounded p-1 hover:bg-black/10"
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <ul className="space-y-1.5">
                  {(diff.validationErrors.length > 0
                    ? diff.validationErrors
                    : exportIssues
                  )
                    .slice(0, 8)
                    .map((issue, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <code className="shrink-0 rounded border border-status-danger-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-status-danger-ink">
                          {issue.cellRef}
                        </code>
                        <span>{issue.message}</span>
                      </li>
                    ))}
                </ul>
              </div>
            )}

            {/* Data Table */}
            {loadingData ? (
              <div className="rounded-panel border border-line-subtle bg-surface p-8 text-center text-sm text-ink-secondary">
                {t.loadingMerchants}
              </div>
            ) : dataError ? (
              <div
                role="alert"
                className="rounded-panel border border-status-danger-border bg-status-danger-bg p-5 text-sm text-status-danger-ink"
              >
                <p className="font-bold">{t.errorLoadingTitle}</p>
                <p className="mt-1 text-xs">{dataError}</p>
                <button
                  type="button"
                  onClick={loadDataset}
                  className="mt-3 inline-flex min-h-[40px] items-center rounded-control bg-destructive px-3.5 text-xs font-semibold text-on-destructive"
                >
                  {t.retryButton}
                </button>
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="rounded-panel border border-line-subtle bg-surface p-8 text-center">
                <p className="text-sm font-bold text-ink-primary">
                  {t.boEmptyRowsTitle}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {t.boEmptyRowsDesc}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-panel border border-line-strong bg-surface">
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line-strong bg-subtle text-xs text-ink-primary">
                      <th className="px-4 py-3 font-bold">ID</th>
                      <th className="px-4 py-3 font-bold">{t.formName}</th>
                      <th className="px-4 py-3 font-bold">{t.formCategory}</th>
                      <th className="px-4 py-3 font-bold">{t.formCity}</th>
                      <th className="px-4 py-3 font-bold">{t.detailCoordinates}</th>
                      <th className="px-4 py-3 font-bold">{t.formStatus}</th>
                      {draftColumns.map((col) => (
                        <th key={col} className="px-4 py-3 font-bold">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{col}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomColumn(col)}
                              aria-label={`${t.boRemoveColumn} ${col}`}
                              title={`${t.boRemoveColumn} ${col}`}
                              className="rounded p-0.5 text-ink-muted hover:bg-status-danger-bg hover:text-status-danger-ink"
                            >
                              <CloseIcon className="h-3 w-3" />
                            </button>
                          </span>
                        </th>
                      ))}
                      <th className="px-4 py-3 text-right font-bold">{t.boActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {pagedRows.map((row) => (
                      <tr key={row.id} className="hover:bg-subtle/60">
                        <td className="px-4 py-3 font-mono text-xs font-medium text-ink-secondary">
                          {row.id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-ink-primary">{row.name}</p>
                          <p className="mt-0.5 max-w-[290px] truncate text-xs text-ink-muted">
                            {row.address}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-ink-primary">
                          {resolveCategoryCode(row.category) ? (
                            <span>{getCategoryLabel(row.category, locale)}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-control border border-status-danger-border bg-status-danger-bg px-2 py-1 font-semibold text-status-danger-ink">
                              <WarningIcon className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                Sel C{draftMerchants.findIndex((m) => m.id === row.id) + 2}:{" "}
                                {row.category || "(kosong)"}
                              </span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-primary">{row.city}</td>
                        <td className="px-4 py-3 font-mono text-xs text-ink-secondary tabular-nums">
                          {Number.isFinite(row.latitude) ? row.latitude.toFixed(4) : "NaN"},{" "}
                          {Number.isFinite(row.longitude) ? row.longitude.toFixed(4) : "NaN"}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftMerchants((prev) =>
                                prev.map((m) =>
                                  m.id === row.id
                                    ? {
                                        ...m,
                                        status:
                                          m.status === "active"
                                            ? "inactive"
                                            : "active",
                                      }
                                    : m
                                )
                              )
                            }
                            className={`inline-flex min-h-[30px] items-center rounded-control border px-2 py-0.5 text-[11px] font-semibold ${
                              row.status === "active"
                                ? "border-status-success-border bg-status-success-bg text-status-success-ink"
                                : "border-status-warn-border bg-status-warn-bg text-status-warn-ink"
                            }`}
                          >
                            {row.status === "active"
                              ? t.activeBadge
                              : t.inactiveBadge}
                          </button>
                        </td>
                        {draftColumns.map((col) => (
                          <td key={col} className="px-3 py-2.5">
                            <input
                              type="text"
                              aria-label={`${row.id} ${col}`}
                              value={row.extraFields?.[col] ?? ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftMerchants((prev) =>
                                  prev.map((m) =>
                                    m.id === row.id
                                      ? {
                                          ...m,
                                          extraFields: {
                                            ...m.extraFields,
                                            [col]: val,
                                          },
                                        }
                                      : m
                                  )
                                );
                              }}
                              className="min-h-[34px] w-[140px] rounded-control border border-line-subtle bg-surface px-2 text-xs text-ink-primary focus:border-line-strong"
                            />
                          </td>
                        ))}
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMerchant(row);
                                setFormModalOpen(true);
                              }}
                              aria-label={`${t.boEdit} ${row.name}`}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-control border border-line-strong bg-surface px-2.5 font-semibold text-ink-primary hover:bg-subtle"
                            >
                              <EditIcon className="h-3.5 w-3.5" />
                              <span>{t.boEdit}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDraftMerchants((prev) =>
                                  prev.filter((m) => m.id !== row.id)
                                );
                              }}
                              aria-label={`${t.boDelete} ${row.name}`}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-control border border-status-danger-border bg-status-danger-bg px-2.5 font-semibold text-status-danger-ink hover:opacity-85"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                              <span>{t.boDelete}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {totalPages > 1 && (
                  <div className="flex items-center justify-between gap-2 border-t border-line-subtle bg-subtle px-4 py-2.5 text-xs">
                    <span className="font-semibold text-ink-secondary tabular-nums">
                      {(safePage - 1) * ROWS_PER_PAGE + 1}-
                      {Math.min(safePage * ROWS_PER_PAGE, filteredRows.length)} /{" "}
                      {filteredRows.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                        className="inline-flex min-h-[34px] items-center rounded-control border border-line-strong bg-surface px-3 font-semibold text-ink-primary hover:bg-canvas disabled:opacity-50"
                      >
                        Prev
                      </button>
                      <span className="px-2 font-mono font-semibold text-ink-primary tabular-nums">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setTablePage((p) => Math.min(totalPages, p + 1))
                        }
                        className="inline-flex min-h-[34px] items-center rounded-control border border-line-strong bg-surface px-3 font-semibold text-ink-primary hover:bg-canvas disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Data Source & File Upload */}
        {activeTab === "datasource" && (
          <section className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2" role="tabpanel">
            {/* Active source + Custom API Override */}
            <div className="space-y-4 rounded-panel border border-line-strong bg-surface p-5">
              <div>
                <h2 className="text-lg font-bold text-ink-primary">
                  {t.dsCurrentTitle}
                </h2>
                <dl className="mt-3 space-y-2.5 rounded-control border border-line-subtle bg-subtle p-4 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="font-semibold text-ink-secondary">{t.dsModeLabel}</dt>
                    <dd className="font-bold text-ink-primary">
                      {localizedSourceLabel}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="font-semibold text-ink-secondary">{t.dsDefaultApiLabel}</dt>
                    <dd className="font-semibold text-ink-primary">
                      {defaultApiConfigured ? t.dsConfigured : t.dsNotConfigured}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="font-semibold text-ink-secondary">{t.dsLastSyncedLabel}</dt>
                    <dd className="font-mono text-xs text-ink-primary tabular-nums">
                      {source?.lastSyncedAt
                        ? new Date(source.lastSyncedAt).toLocaleString()
                        : "-"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="border-t border-line-subtle pt-4">
                <h3 className="text-base font-bold text-ink-primary">
                  {t.dsCustomApiTitle}
                </h3>
                <p className="mt-1 text-xs text-ink-secondary">
                  {t.dsCustomApiDesc}
                </p>
                <div className="mt-3 space-y-3">
                  <div>
                    <label
                      htmlFor="custom-sheet-url"
                      className="mb-1 block text-xs font-semibold text-ink-secondary"
                    >
                      Sheet API / Google Sheet URL
                    </label>
                    <input
                      id="custom-sheet-url"
                      type="url"
                      value={customApiUrl}
                      onChange={(e) => setCustomApiUrl(e.target.value)}
                      placeholder={t.dsCustomApiPlaceholder}
                      className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 font-mono text-xs text-ink-primary placeholder:text-ink-muted"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={apiBusy || !customApiUrl.trim()}
                      onClick={handleTestCustomApi}
                      className="inline-flex min-h-[44px] items-center rounded-control border border-line-strong bg-surface px-3.5 text-xs font-semibold text-ink-primary hover:bg-subtle disabled:opacity-55"
                    >
                      {t.dsTestBtn}
                    </button>
                    <button
                      type="button"
                      disabled={apiBusy || !customApiUrl.trim()}
                      onClick={() =>
                        guardAction(() => handlePullAndActivateApi(false))
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-brand-primary px-4 text-xs font-bold text-brand-on-primary hover:bg-brand-primary-hover disabled:opacity-55"
                    >
                      <SyncIcon className="h-4 w-4" />
                      <span>{t.dsPullAndActivateBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={apiBusy}
                      onClick={() => guardAction(handleResetToDefault)}
                      className="inline-flex min-h-[44px] items-center rounded-control border border-line-subtle bg-subtle px-3.5 text-xs font-semibold text-ink-primary hover:border-line-strong"
                    >
                      {t.dsResetDefaultBtn}
                    </button>
                  </div>
                  {apiTestResult && (
                    <div
                      role="status"
                      className={`rounded-control border px-3 py-2.5 text-xs font-semibold ${
                        apiTestResult.kind === "ok"
                          ? "border-status-success-border bg-status-success-bg text-status-success-ink"
                          : "border-status-danger-border bg-status-danger-bg text-status-danger-ink"
                      }`}
                    >
                      {apiTestResult.text}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* File Upload & Pre-Import Checker */}
            <div className="space-y-4 rounded-panel border border-line-strong bg-surface p-5">
              <div>
                <h2 className="text-lg font-bold text-ink-primary">
                  {t.dsUploadTitle}
                </h2>
                <p className="mt-1 text-xs text-ink-secondary">
                  {t.dsUploadDesc}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadTemplateFile("xlsx", locale)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control border border-line-strong bg-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-surface"
                >
                  <DownloadIcon className="h-4 w-4" />
                  <span>{t.boDownloadTemplateXlsx}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadTemplateFile("csv", locale)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control border border-line-strong bg-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-surface"
                >
                  <DownloadIcon className="h-4 w-4" />
                  <span>{t.boDownloadTemplateCsv}</span>
                </button>
              </div>

              <Listbox<ImportMode>
                label="Mode Import"
                ariaLabel="Import mode"
                value={importMode}
                onChange={setImportMode}
                options={[
                  { value: "replace", label: t.dsUploadModeReplace },
                  { value: "upsert", label: t.dsUploadModeUpsert },
                ]}
              />

              <div>
                <input
                  ref={fileInputRef}
                  id="spreadsheet-file-input"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <label
                  htmlFor="spreadsheet-file-input"
                  className="flex min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-panel border-2 border-dashed border-line-strong bg-subtle p-4 text-center text-sm font-semibold text-ink-primary hover:bg-surface"
                >
                  <UploadIcon className="h-6 w-6 text-brand-primary" />
                  <span>{t.dsUploadChooseFile}</span>
                  <span className="text-xs font-normal text-ink-secondary">
                    .xlsx, .xls, .csv
                  </span>
                </label>
              </div>

              {uploadError && (
                <div
                  role="alert"
                  className="rounded-control border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-xs font-semibold text-status-danger-ink"
                >
                  {uploadError}
                </div>
              )}

              {uploadInspection && (
                <div className="space-y-3 rounded-control border border-line-strong bg-subtle p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-ink-primary">
                      {t.dsUploadPreviewHeading}: {uploadInspection.fileName}
                    </p>
                    <span className="font-mono font-semibold text-ink-primary tabular-nums">
                      {uploadInspection.merchants.length} rows
                    </span>
                  </div>

                  {uploadInspection.extraColumns.length > 0 && (
                    <p className="text-ink-secondary">
                      <span className="font-semibold text-ink-primary">
                        {t.dsUploadExtraColsDetected}:{" "}
                      </span>
                      {uploadInspection.extraColumns.join(", ")}
                    </p>
                  )}

                  {uploadInspection.issues.length === 0 ? (
                    <p className="rounded-control border border-status-success-border bg-status-success-bg px-3 py-2 font-semibold text-status-success-ink">
                      {t.dsUploadNoIssues}
                    </p>
                  ) : (
                    <div className="space-y-2 rounded-control border border-status-danger-border bg-status-danger-bg p-3 text-status-danger-ink">
                      <p className="font-bold">{t.dsUploadIssuesHeading}</p>
                      <ul className="max-h-40 space-y-1.5 overflow-y-auto">
                        {uploadInspection.issues.slice(0, 12).map((issue, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <code className="shrink-0 rounded border border-status-danger-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-status-danger-ink">
                              {issue.cellRef}
                            </code>
                            <span>{issue.message}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={uploadInspection.issues.length > 0}
                    onClick={handleApplyUploadToDraft}
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-control bg-brand-primary px-4 text-xs font-bold text-brand-on-primary hover:bg-brand-primary-hover disabled:opacity-50"
                  >
                    {t.dsUploadApplyDraftBtn}
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Tab 3: Easy-to-read Google Sheet Guide (no env config shown) */}
        {activeTab === "guide" && (
          <section className="mt-4 space-y-5" role="tabpanel">
            <div className="rounded-panel border border-line-strong bg-surface p-5 sm:p-6">
              <h2 className="text-xl font-bold text-ink-primary">{t.guideTitle}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                {t.guideDesc}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-panel border border-line-subtle bg-subtle p-4">
                  <h3 className="text-sm font-bold text-ink-primary">
                    {t.guideStep1Title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    {t.guideStep1}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {STANDARD_HEADERS.map((header) => (
                      <code
                        key={header}
                        className="rounded-control border border-line-subtle bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-primary"
                      >
                        {header}
                      </code>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyHeaders}
                    className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary hover:bg-canvas"
                  >
                    {copiedHeaders ? (
                      <CheckIcon className="h-3.5 w-3.5 text-status-success-ink" />
                    ) : (
                      <CopyIcon className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedHeaders
                        ? t.guideCopiedHeadersBtn
                        : t.guideCopyHeadersBtn}
                    </span>
                  </button>
                </div>

                <div className="rounded-panel border border-line-subtle bg-subtle p-4">
                  <h3 className="text-sm font-bold text-ink-primary">
                    {t.guideStep2Title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    {t.guideStep2}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyScript}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control bg-brand-primary px-3.5 text-xs font-bold text-brand-on-primary hover:bg-brand-primary-hover"
                    >
                      {copiedScript ? (
                        <CheckIcon className="h-4 w-4" />
                      ) : (
                        <CopyIcon className="h-4 w-4" />
                      )}
                      <span>
                        {copiedScript ? t.guideCopiedScriptBtn : t.guideCopyScriptBtn}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowScriptCode((prev) => !prev)}
                      aria-expanded={showScriptCode}
                      className="inline-flex min-h-[40px] items-center rounded-control border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary hover:bg-canvas"
                    >
                      {showScriptCode ? t.guideHideCode : t.guideShowCode}
                    </button>
                  </div>
                </div>

                <div className="rounded-panel border border-line-subtle bg-subtle p-4">
                  <h3 className="text-sm font-bold text-ink-primary">
                    {t.guideStep3Title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    {t.guideStep3}
                  </p>
                </div>

                <div className="rounded-panel border border-line-subtle bg-subtle p-4">
                  <h3 className="text-sm font-bold text-ink-primary">
                    {t.guideStep4Title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    {t.guideStep4}
                  </p>
                </div>
              </div>

              {showScriptCode && (
                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-secondary">
                      Code.gs
                    </span>
                  </div>
                  <pre className="max-h-[300px] overflow-auto rounded-control border border-line-strong bg-[#081426] p-4 font-mono text-xs leading-relaxed text-[#E8F0FB]">
                    <code>{APPS_SCRIPT_TEMPLATE}</code>
                  </pre>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Sticky Unsaved Changes Bar */}
      <UnsavedChangesBar
        diff={diff}
        canPushSheet={canPushSheet}
        saving={savingDraft}
        onSave={() => handleSaveDraft()}
        onDownload={handleDownloadModified}
        onDiscard={() => handleDiscardDraft()}
      />

      {/* Merchant Add/Edit Modal */}
      {formModalOpen && (
        <MerchantFormModal
          initialMerchant={editingMerchant}
          extraColumns={draftColumns}
          existingIds={draftMerchants.map((m) => m.id)}
          onSave={handleUpsertMerchantForm}
          onClose={() => {
            setFormModalOpen(false);
            setEditingMerchant(null);
          }}
        />
      )}

      {/* Add Custom Column Modal */}
      {addColOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#081426]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-col-title"
        >
          <form
            onSubmit={handleAddCustomColumn}
            className="w-full max-w-sm rounded-panel border border-line-strong bg-surface p-5 shadow-dialog"
          >
            <h2 id="add-col-title" className="text-lg font-bold text-ink-primary">
              {t.boExtraColHeading}
            </h2>
            <div className="mt-4">
              <label
                htmlFor="new-col-input"
                className="mb-1.5 block text-xs font-semibold text-ink-secondary"
              >
                {t.boExtraColNameLabel}
              </label>
              <input
                id="new-col-input"
                type="text"
                autoFocus
                value={newColName}
                onChange={(e) => {
                  setNewColName(e.target.value);
                  setNewColError(null);
                }}
                placeholder={t.boExtraColPlaceholder}
                className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 font-mono text-sm text-ink-primary placeholder:text-ink-muted"
              />
              {newColError && (
                <p className="mt-1.5 text-xs font-semibold text-status-danger-ink">
                  {newColError}
                </p>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAddColOpen(false);
                  setNewColError(null);
                }}
                className="inline-flex min-h-[40px] items-center rounded-control border border-line-strong px-3.5 text-xs font-semibold text-ink-primary hover:bg-subtle"
              >
                {t.boExtraColCancel}
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center rounded-control bg-brand-primary px-4 text-xs font-bold text-brand-on-primary hover:bg-brand-primary-hover"
              >
                {t.boExtraColCreate}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safety Double-Check Modal when leaving or switching source with unsaved changes */}
      {pendingAction && (
        <DoubleCheckModal
          diff={diff}
          canPushSheet={canPushSheet}
          saving={savingDraft}
          errorMsg={modalError}
          onSaveAndContinue={() => handleSaveDraft(pendingAction)}
          onDownload={handleDownloadModified}
          onDiscardAndContinue={() => handleDiscardDraft(pendingAction)}
          onStay={() => {
            setPendingAction(null);
            setModalError(null);
          }}
        />
      )}
    </div>
  );
}
