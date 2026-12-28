import type {
  DraftDiffSummary,
  LocaleCode,
  Merchant,
  ValidationIssue,
} from "@/types/merchant";
import { isValidCoordinate } from "@/lib/geo";
import {
  getAllowedCategoryNames,
  resolveCategoryCode,
  suggestClosestCategory,
} from "@/lib/categories";

const COMPARED_FIELDS: Array<keyof Merchant> = [
  "name",
  "category",
  "address",
  "city",
  "latitude",
  "longitude",
  "operatingHours",
  "phone",
  "paymentMethods",
  "status",
];

function formatCategoryErrorMessage(
  locale: LocaleCode,
  excelRow: number,
  cellRef: string,
  merchantLabel: string,
  rawCategory: string,
  suggestion: string | null,
  allowedList: string
): string {
  const isEmpty = !rawCategory.trim();
  if (locale === "en") {
    if (isEmpty) {
      return `Row ${excelRow} (Cell ${cellRef}), ${merchantLabel}: Column "kategori" is empty. Allowed options: ${allowedList}.`;
    }
    const hint = suggestion ? ` Did you mean "${suggestion}"?` : "";
    return `Row ${excelRow} (Cell ${cellRef}), ${merchantLabel}: Invalid category "${rawCategory}" in column "kategori".${hint} Allowed options: ${allowedList}.`;
  }
  if (locale === "zh") {
    if (isEmpty) {
      return `第 ${excelRow} 行 (单元格 ${cellRef}), ${merchantLabel}: "kategori" 列为空。允许的选项: ${allowedList}。`;
    }
    const hint = suggestion ? ` 您是指 "${suggestion}" 吗？` : "";
    return `第 ${excelRow} 行 (单元格 ${cellRef}), ${merchantLabel}: "kategori" 列中的 "${rawCategory}" 无效。${hint}允许的选项: ${allowedList}。`;
  }
  if (locale === "ja") {
    if (isEmpty) {
      return `${excelRow} 行目 (セル ${cellRef}), ${merchantLabel}: "kategori" 列が空です。有効な選択肢: ${allowedList}。`;
    }
    const hint = suggestion ? ` "${suggestion}" の誤りですか？` : "";
    return `${excelRow} 行目 (セル ${cellRef}), ${merchantLabel}: "kategori" 列の値 "${rawCategory}" は無効です。${hint}有効な選択肢: ${allowedList}。`;
  }
  if (locale === "ko") {
    if (isEmpty) {
      return `${excelRow}행 (셀 ${cellRef}), ${merchantLabel}: "kategori" 열이 비어 있습니다. 허용 항목: ${allowedList}.`;
    }
    const hint = suggestion ? ` "${suggestion}"을(를) 의도하셨나요?` : "";
    return `${excelRow}행 (셀 ${cellRef}), ${merchantLabel}: "kategori" 열의 "${rawCategory}" 값이 올바르지 않습니다.${hint} 허용 항목: ${allowedList}.`;
  }

  // Default: Bahasa Indonesia
  if (isEmpty) {
    return `Baris ${excelRow} (Sel ${cellRef}), ${merchantLabel}: Kolom "kategori" kosong. Pilihan resmi: ${allowedList}.`;
  }
  const hint = suggestion ? ` Maksud Anda "${suggestion}"?` : "";
  return `Baris ${excelRow} (Sel ${cellRef}), ${merchantLabel}: Penulisan kategori "${rawCategory}" pada kolom "kategori" tidak valid.${hint} Pilihan resmi: ${allowedList}.`;
}

export function validateMerchants(
  merchants: Merchant[],
  locale: LocaleCode = "id"
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seenIds = new Set<string>();
  const allowedList = getAllowedCategoryNames(locale).join(", ");

  merchants.forEach((m, index) => {
    const rowNumber = index + 1;
    const excelRow = index + 2; // Row 1 is header row in Excel/CSV
    const id = m.id.trim();
    const mName = m.name.trim();
    const displayId = id || `(Baris ${excelRow})`;
    const merchantLabel = mName ? `ID ${displayId} (${mName})` : `ID ${displayId}`;

    if (!id) {
      issues.push({
        rowIndex: rowNumber,
        excelRow,
        cellRef: `A${excelRow}`,
        merchantId: displayId,
        merchantName: mName,
        field: "id",
        message: `Baris ${excelRow} (Sel A${excelRow}): ID merchant wajib diisi.`,
        severity: "error",
      });
    } else if (seenIds.has(id)) {
      issues.push({
        rowIndex: rowNumber,
        excelRow,
        cellRef: `A${excelRow}`,
        merchantId: id,
        merchantName: mName,
        field: "id",
        invalidValue: id,
        message: `Baris ${excelRow} (Sel A${excelRow}), ${merchantLabel}: ID duplikat "${id}".`,
        severity: "error",
      });
    } else {
      seenIds.add(id);
    }

    if (!mName) {
      issues.push({
        rowIndex: rowNumber,
        excelRow,
        cellRef: `B${excelRow}`,
        merchantId: displayId,
        merchantName: mName,
        field: "name",
        message: `Baris ${excelRow} (Sel B${excelRow}), ${merchantLabel}: Nama merchant wajib diisi.`,
        severity: "error",
      });
    }

    const resolvedCat = resolveCategoryCode(m.category);
    if (!resolvedCat) {
      const suggestion = suggestClosestCategory(m.category, locale);
      issues.push({
        rowIndex: rowNumber,
        excelRow,
        cellRef: `C${excelRow}`,
        merchantId: displayId,
        merchantName: mName,
        field: "category",
        invalidValue: m.category,
        suggestion,
        message: formatCategoryErrorMessage(
          locale,
          excelRow,
          `C${excelRow}`,
          merchantLabel,
          m.category,
          suggestion,
          allowedList
        ),
        severity: "error",
      });
    }

    if (!m.address.trim()) {
      issues.push({
        rowIndex: rowNumber,
        excelRow,
        cellRef: `D${excelRow}`,
        merchantId: displayId,
        merchantName: mName,
        field: "address",
        message: `Baris ${excelRow} (Sel D${excelRow}), ${merchantLabel}: Alamat wajib diisi.`,
        severity: "error",
      });
    }

    if (!isValidCoordinate(m.latitude, m.longitude)) {
      issues.push({
        rowIndex: rowNumber,
        excelRow,
        cellRef: `F${excelRow}:G${excelRow}`,
        merchantId: displayId,
        merchantName: mName,
        field: "coordinates",
        message: `Baris ${excelRow} (Sel F${excelRow}:G${excelRow}), ${merchantLabel}: Koordinat latitude (-90..90) atau longitude (-180..180) tidak valid.`,
        severity: "error",
      });
    }
  });

  return issues;
}

export function computeDraftDiff(
  baselineMerchants: Merchant[],
  draftMerchants: Merchant[],
  baselineColumns: string[],
  draftColumns: string[],
  locale: LocaleCode = "id"
): DraftDiffSummary {
  const baselineMap = new Map(baselineMerchants.map((m) => [m.id, m]));
  const draftMap = new Map(draftMerchants.map((m) => [m.id, m]));

  const addedRows: Merchant[] = [];
  const modifiedRows: DraftDiffSummary["modifiedRows"] = [];
  const deletedRows: Merchant[] = [];

  for (const draft of draftMerchants) {
    const base = baselineMap.get(draft.id);
    if (!base) {
      addedRows.push(draft);
      continue;
    }

    const changedFields: string[] = [];
    for (const field of COMPARED_FIELDS) {
      if (field === "latitude" || field === "longitude") {
        if (Math.abs(base[field] - draft[field]) > 1e-7) {
          changedFields.push(field);
        }
      } else if (field === "category") {
        const bCat = resolveCategoryCode(base.category) ?? base.category.trim();
        const dCat = resolveCategoryCode(draft.category) ?? draft.category.trim();
        if (bCat !== dCat) {
          changedFields.push(field);
        }
      } else if (String(base[field]).trim() !== String(draft[field]).trim()) {
        changedFields.push(field);
      }
    }

    const extraKeys = new Set([
      ...Object.keys(base.extraFields || {}),
      ...Object.keys(draft.extraFields || {}),
    ]);
    for (const key of extraKeys) {
      const beforeVal = (base.extraFields?.[key] ?? "").trim();
      const afterVal = (draft.extraFields?.[key] ?? "").trim();
      if (beforeVal !== afterVal) {
        changedFields.push(key);
      }
    }

    if (changedFields.length > 0) {
      modifiedRows.push({ before: base, after: draft, changedFields });
    }
  }

  for (const base of baselineMerchants) {
    if (!draftMap.has(base.id)) {
      deletedRows.push(base);
    }
  }

  const baseColSet = new Set(baselineColumns);
  const draftColSet = new Set(draftColumns);
  const addedColumns = draftColumns.filter((c) => !baseColSet.has(c));
  const removedColumns = baselineColumns.filter((c) => !draftColSet.has(c));
  const validationErrors = validateMerchants(draftMerchants, locale);

  const isDirty =
    addedRows.length > 0 ||
    modifiedRows.length > 0 ||
    deletedRows.length > 0 ||
    addedColumns.length > 0 ||
    removedColumns.length > 0;

  return {
    addedRows,
    modifiedRows,
    deletedRows,
    addedColumns,
    removedColumns,
    validationErrors,
    isDirty,
  };
}
