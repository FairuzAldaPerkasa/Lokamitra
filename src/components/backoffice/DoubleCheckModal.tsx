"use client";

import React, { useEffect } from "react";
import type { DraftDiffSummary } from "@/types/merchant";
import { useAppPreferences } from "@/context/AppPreferencesContext";
import { DownloadIcon, WarningIcon } from "@/components/Icons";

interface DoubleCheckModalProps {
  diff: DraftDiffSummary;
  canPushSheet: boolean;
  saving: boolean;
  errorMsg: string | null;
  onSaveAndContinue: () => void;
  onDownload: (format: "xlsx" | "csv") => void;
  onDiscardAndContinue: () => void;
  onStay: () => void;
}

export function DoubleCheckModal({
  diff,
  canPushSheet,
  saving,
  errorMsg,
  onSaveAndContinue,
  onDownload,
  onDiscardAndContinue,
  onStay,
}: DoubleCheckModalProps) {
  const { t } = useAppPreferences();
  const hasErrors = diff.validationErrors.length > 0;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onStay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onStay]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#081426]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="double-check-title"
    >
      <div className="w-full max-w-lg rounded-panel border border-line-strong bg-surface p-6 shadow-dialog">
        <div className="flex items-start gap-3">
          <WarningIcon className="mt-0.5 h-6 w-6 shrink-0 text-status-warn-ink" />
          <div>
            <h2
              id="double-check-title"
              className="text-lg font-bold text-ink-primary"
            >
              {t.doubleCheckTitle}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              {t.doubleCheckDesc}
            </p>
          </div>
        </div>

        {/* Clean non-zero modification chips */}
        <div className="mt-4 flex flex-wrap gap-2 rounded-control border border-line-subtle bg-subtle p-3 text-xs font-semibold tabular-nums">
          {diff.addedRows.length > 0 && (
            <span className="rounded-control border border-status-success-border bg-status-success-bg px-2.5 py-1 text-status-success-ink">
              +{diff.addedRows.length} {t.unsavedRowsAdded}
            </span>
          )}
          {diff.modifiedRows.length > 0 && (
            <span className="rounded-control border border-status-warn-border bg-surface px-2.5 py-1 text-ink-primary">
              {diff.modifiedRows.length} {t.unsavedRowsModified}
            </span>
          )}
          {diff.deletedRows.length > 0 && (
            <span className="rounded-control border border-status-danger-border bg-status-danger-bg px-2.5 py-1 text-status-danger-ink">
              -{diff.deletedRows.length} {t.unsavedRowsDeleted}
            </span>
          )}
          {diff.addedColumns.length > 0 && (
            <span className="rounded-control border border-line-strong bg-surface px-2.5 py-1 text-ink-primary">
              +{diff.addedColumns.length} {t.unsavedColsAdded}
            </span>
          )}
        </div>

        {!canPushSheet && (
          <p className="mt-3 rounded-control border border-status-warn-border bg-status-warn-bg px-3 py-2 text-xs leading-relaxed text-status-warn-ink">
            {t.doubleCheckReadOnlyNote}
          </p>
        )}

        {hasErrors && (
          <p className="mt-3 rounded-control border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-semibold text-status-danger-ink">
            {diff.validationErrors.length} {t.unsavedValidationErrors}:{" "}
            {diff.validationErrors[0].message}
          </p>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="mt-3 rounded-control border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-semibold text-status-danger-ink"
          >
            {errorMsg}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onSaveAndContinue}
            disabled={saving || hasErrors}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-control bg-brand-primary px-4 text-sm font-bold text-brand-on-primary hover:bg-brand-primary-hover disabled:opacity-55"
          >
            {saving
              ? t.unsavedSaving
              : canPushSheet
                ? t.unsavedSavePushBtn
                : t.unsavedSaveActiveBtn}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onDownload("xlsx")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary hover:bg-subtle"
            >
              <DownloadIcon className="h-4 w-4" />
              <span>{t.unsavedDownloadXlsxBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => onDownload("csv")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary hover:bg-subtle"
            >
              <DownloadIcon className="h-4 w-4" />
              <span>{t.unsavedDownloadCsvBtn}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onDiscardAndContinue}
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-destructive px-3 text-xs font-semibold text-on-destructive hover:bg-destructive-hover disabled:opacity-60"
            >
              {t.unsavedDiscardBtn}
            </button>
            <button
              type="button"
              onClick={onStay}
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-line-strong bg-subtle px-3 text-xs font-semibold text-ink-primary hover:bg-surface disabled:opacity-60"
            >
              {t.doubleCheckStayBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
