import * as XLSX from "xlsx";
import type { LocaleCode, Merchant, ValidationIssue } from "@/types/merchant";
import {
  merchantToFlatRow,
  normalizeRowsToMerchants,
  STANDARD_HEADERS,
} from "@/lib/sheet-adapter";
import { SAMPLE_MERCHANTS } from "@/lib/sample-merchants";
import { validateMerchants } from "@/lib/diff-checker";
import { getAllowedCategoryNames } from "@/lib/categories";

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Builds an .xlsx binary array with a strict Excel Data Validation dropdown
 * injected into column C (kategori, C2:C1000) and column K (status, K2:K1000)
 * referencing the companion Daftar_Kategori sheet (errorStyle="stop").
 */
export function buildWorkbookWithDropdownValidation(
  rows: Array<Record<string, string | number>>,
  headers: string[],
  locale: LocaleCode
): Uint8Array {
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: headers });
  worksheet["!cols"] = headers.map((h) => {
    if (h === "alamat" || h === "nama_merchant" || h === "metode_pembayaran") {
      return { wch: 30 };
    }
    if (h === "kategori") return { wch: 24 };
    return { wch: 16 };
  });

  const allowedCategories = getAllowedCategoryNames(locale);
  const statusValues = ["active", "inactive"];
  const maxRefRows = Math.max(allowedCategories.length, statusValues.length);
  const refAoa: string[][] = [["Kategori Resmi", "Status Resmi"]];
  for (let i = 0; i < maxRefRows; i += 1) {
    refAoa.push([allowedCategories[i] ?? "", statusValues[i] ?? ""]);
  }
  const refSheet = XLSX.utils.aoa_to_sheet(refAoa);
  refSheet["!cols"] = [{ wch: 26 }, { wch: 16 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Merchants");
  XLSX.utils.book_append_sheet(workbook, refSheet, "Daftar_Kategori");

  const rawArray = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  }) as ArrayBuffer;

  try {
    const cfb = XLSX.CFB.read(new Uint8Array(rawArray), { type: "array" });
    const sheetEntry = XLSX.CFB.find(cfb, "/xl/worksheets/sheet1.xml");
    if (sheetEntry && sheetEntry.content) {
      const decoder = new TextDecoder();
      const encoder = new TextEncoder();
      let xml = decoder.decode(new Uint8Array(sheetEntry.content as ArrayLike<number>));

      const catEndRow = allowedCategories.length + 1;
      const maxValRow = Math.max(10000, rows.length + 1000);
      const errTitle =
        locale === "en" ? "Invalid Category" : "Kategori Tidak Valid";
      const errMsg =
        locale === "en"
          ? "Select one of the official categories from the dropdown list."
          : "Pilih salah satu kategori resmi dari dropdown yang tersedia. Input selain daftar tidak diizinkan.";
      const promptTitle =
        locale === "en" ? "Select Category" : "Pilih Kategori";
      const promptMsg =
        locale === "en"
          ? "Click the cell arrow to pick an official category."
          : "Klik panah dropdown pada sel untuk memilih kategori.";

      const dvXml =
        `<dataValidations count="2">` +
        `<dataValidation type="list" allowBlank="0" showInputMessage="1" showErrorMessage="1" errorStyle="stop" ` +
        `errorTitle="${xmlEscape(errTitle)}" error="${xmlEscape(errMsg)}" ` +
        `promptTitle="${xmlEscape(promptTitle)}" prompt="${xmlEscape(promptMsg)}" sqref="C2:C${maxValRow}">` +
        `<formula1>Daftar_Kategori!$A$2:$A$${catEndRow}</formula1>` +
        `</dataValidation>` +
        `<dataValidation type="list" allowBlank="0" showInputMessage="1" showErrorMessage="1" errorStyle="stop" ` +
        `errorTitle="Status" error="Pilih active atau inactive dari dropdown." sqref="K2:K${maxValRow}">` +
        `<formula1>Daftar_Kategori!$B$2:$B$3</formula1>` +
        `</dataValidation>` +
        `</dataValidations>`;

      if (xml.includes("<ignoredErrors")) {
        xml = xml.replace("<ignoredErrors", `${dvXml}<ignoredErrors`);
      } else {
        xml = xml.replace("</worksheet>", `${dvXml}</worksheet>`);
      }

      sheetEntry.content = Array.from(encoder.encode(xml)) as unknown as typeof sheetEntry.content;
      const zipped = XLSX.CFB.write(cfb, {
        fileType: "zip",
        type: "array",
      }) as ArrayBuffer;
      return new Uint8Array(zipped);
    }
  } catch {
    // Fallback to rawArray if CFB zip mutation is unsupported
  }

  return new Uint8Array(rawArray);
}

export function downloadTemplateFile(
  format: "xlsx" | "csv",
  locale: LocaleCode = "id"
): void {
  const sampleRows = SAMPLE_MERCHANTS.slice(0, 3).map((m) =>
    merchantToFlatRow(m, [], locale)
  );
  const headers = [...STANDARD_HEADERS];

  if (format === "csv") {
    const worksheet = XLSX.utils.json_to_sheet(sampleRows, { header: headers });
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    triggerBlobDownload(
      new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }),
      "lokamitra-template.csv"
    );
    return;
  }

  const xlsxBytes = buildWorkbookWithDropdownValidation(
    sampleRows,
    headers,
    locale
  );
  triggerBlobDownload(
    new Blob([xlsxBytes as unknown as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "lokamitra-template.xlsx"
  );
}

export function exportMerchantsFile(
  merchants: Merchant[],
  extraColumns: string[],
  format: "xlsx" | "csv",
  filenamePrefix = "lokamitra-merchants",
  locale: LocaleCode = "id"
): ValidationIssue[] {
  const issues = validateMerchants(merchants, locale);
  if (issues.length > 0) {
    return issues;
  }

  const headers = [...STANDARD_HEADERS, ...extraColumns];
  const rows = merchants.map((m) => merchantToFlatRow(m, extraColumns, locale));
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "csv") {
    const worksheet = XLSX.utils.json_to_sheet(rows, { header: headers });
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    triggerBlobDownload(
      new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }),
      `${filenamePrefix}-${stamp}.csv`
    );
    return [];
  }

  const xlsxBytes = buildWorkbookWithDropdownValidation(rows, headers, locale);
  triggerBlobDownload(
    new Blob([xlsxBytes as unknown as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `${filenamePrefix}-${stamp}.xlsx`
  );
  return [];
}

export async function parseSpreadsheetFile(
  file: File,
  locale: LocaleCode = "id"
): Promise<{
  merchants: Merchant[];
  extraColumns: string[];
  issues: ValidationIssue[];
  fileName: string;
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const targetSheetName =
    workbook.SheetNames.find((n) => n !== "Daftar_Kategori") ??
    workbook.SheetNames[0];
  if (!targetSheetName) {
    throw new Error("File spreadsheet kosong atau tidak memiliki sheet.");
  }

  const worksheet = workbook.Sheets[targetSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: "",
  });

  if (rawRows.length === 0) {
    throw new Error("Tidak ada baris data yang ditemukan di dalam file.");
  }

  const normalized = normalizeRowsToMerchants(rawRows);
  const issues = validateMerchants(normalized.merchants, locale);

  return {
    merchants: normalized.merchants,
    extraColumns: normalized.extraColumns,
    issues,
    fileName: file.name,
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
