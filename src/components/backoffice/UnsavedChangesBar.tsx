"use client";

import React from "react";
import type { DraftDiffSummary } from "@/types/merchant";
import { useAppPreferences } from "@/context/AppPreferencesContext";
import { DownloadIcon, WarningIcon } from "@/components/Icons";

interface UnsavedChangesBarProps {
  diff: DraftDiffSummary;
  canPushSheet: boolean;
  saving: boolean;
  onSave: () => void;
  onDownload: (format: "xlsx" | "csv") => void;
  onDiscard: () => void;
}

export function UnsavedChangesBar({
  diff,
  canPushSheet,
  saving,
  onSave,
  onDownload,
  onDiscard,
}: UnsavedChangesBarProps) {
  const { t } = useAppPreferences();
  if (!diff.isDirty) return null;

  const hasErrors = diff.validationErrors.length > 0;

  return (
    <div
      role="region"
      aria-label={t.unsavedSummaryTitle}
      className="sticky bottom-0 z-30 border-t-2 border-status-warn-border bg-status-warn-bg px-4 py-3 text-status-warn-ink shadow-dialog"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2.5">
          <WarningIcon className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1.5">
            <p className="text-sm font-bold">{t.unsavedSummaryTitle}</p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold tabular-nums">
              {diff.addedRows.length > 0 && (
                <span className="rounded-control border border-status-success-border bg-status-success-bg px-2 py-0.5 text-status-success-ink">
                  +{diff.addedRows.length} {t.unsavedRowsAdded}
                </span>
              )}
              {diff.modifiedRows.length > 0 && (
                <span className="rounded-control border border-status-warn-border bg-surface px-2 py-0.5 text-ink-primary">
                  {diff.modifiedRows.length} {t.unsavedRowsModified}
                </span>
              )}
              {diff.deletedRows.length > 0 && (
                <span className="rounded-control border border-status-danger-border bg-status-danger-bg px-2 py-0.5 text-status-danger-ink">
                  -{diff.deletedRows.length} {t.unsavedRowsDeleted}
                </span>
              )}
              {diff.addedColumns.length > 0 && (
                <span className="rounded-control border border-line-strong bg-surface px-2 py-0.5 text-ink-primary">
                  +{diff.addedColumns.length} {t.unsavedColsAdded}
                </span>
              )}
              {hasErrors && (
                <span className="rounded-control border border-status-danger-border bg-status-danger-bg px-2 py-0.5 text-status-danger-ink">
                  {diff.validationErrors.length} {t.unsavedValidationErrors}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onDownload("xlsx")}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control border border-status-warn-border bg-surface px-3 text-xs font-semibold text-ink-primary hover:bg-subtle"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span>{t.unsavedDownloadXlsxBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => onDownload("csv")}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control border border-status-warn-border bg-surface px-3 text-xs font-semibold text-ink-primary hover:bg-subtle"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span>{t.unsavedDownloadCsvBtn}</span>
          </button>
          <button
            type="button"
            onClick={onDiscard}
            disabled={saving}
            className="inline-flex min-h-[40px] items-center rounded-control border border-status-danger-border bg-surface px-3 text-xs font-semibold text-status-danger-ink hover:bg-status-danger-bg disabled:opacity-60"
          >
            {t.unsavedDiscardBtn}
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving || hasErrors}
            className="inline-flex min-h-[40px] items-center rounded-control bg-brand-primary px-4 text-xs font-bold text-brand-on-primary hover:bg-brand-primary-hover disabled:opacity-55"
          >
            {saving
              ? t.unsavedSaving
              : canPushSheet
                ? t.unsavedSavePushBtn
                : t.unsavedSaveActiveBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
