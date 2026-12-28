import type { LocaleCode } from "@/types/merchant";

export const CATEGORY_CODES = [
  "food_beverage",
  "retail_grocery",
  "health_pharmacy",
  "books_lifestyle",
  "fuel_automotive",
  "hotel_travel",
  "electronics_gadgets",
  "services",
] as const;

export type MerchantCategoryCode = (typeof CATEGORY_CODES)[number];

export const CATEGORY_LABELS: Record<
  MerchantCategoryCode,
  Record<LocaleCode, string>
> = {
  food_beverage: {
    id: "Kuliner & Minuman",
    en: "Food & Beverage",
    zh: "餐饮美食",
    ja: "飲食・カフェ",
    ko: "식음료",
  },
  retail_grocery: {
    id: "Ritel & Supermarket",
    en: "Retail & Grocery",
    zh: "零售与超市",
    ja: "小売・スーパー",
    ko: "소매·마트",
  },
  health_pharmacy: {
    id: "Kesehatan & Apotek",
    en: "Health & Pharmacy",
    zh: "医疗与药房",
    ja: "医療・薬局",
    ko: "의료·약국",
  },
  books_lifestyle: {
    id: "Gaya Hidup & Hiburan",
    en: "Lifestyle & Books",
    zh: "生活与文化",
    ja: "ライフスタイル・書籍",
    ko: "라이프스타일·도서",
  },
  fuel_automotive: {
    id: "SPBU & Otomotif",
    en: "Fuel & Automotive",
    zh: "加油站与汽车",
    ja: "燃料・自動車",
    ko: "주유·자동차",
  },
  hotel_travel: {
    id: "Hotel & Perjalanan",
    en: "Hotel & Travel",
    zh: "酒店与旅行",
    ja: "ホテル・旅行",
    ko: "호텔·여행",
  },
  electronics_gadgets: {
    id: "Elektronik & Gadget",
    en: "Electronics & Gadgets",
    zh: "电子与数码",
    ja: "家電・ガジェット",
    ko: "전자·디지털",
  },
  services: {
    id: "Jasa & Layanan",
    en: "Services",
    zh: "生活服务",
    ja: "サービス",
    ko: "서비스",
  },
};

const LEGACY_ALIASES: Record<string, MerchantCategoryCode> = {
  "books & lifestyle": "books_lifestyle",
  "lifestyle & entertainment": "books_lifestyle",
};

function buildLookupMap(): Map<string, MerchantCategoryCode> {
  const map = new Map<string, MerchantCategoryCode>();
  for (const code of CATEGORY_CODES) {
    map.set(code.toLowerCase(), code);
    const translations = CATEGORY_LABELS[code];
    for (const label of Object.values(translations)) {
      map.set(label.trim().toLowerCase(), code);
    }
  }
  for (const [alias, code] of Object.entries(LEGACY_ALIASES)) {
    map.set(alias.toLowerCase(), code);
  }
  return map;
}

const CATEGORY_LOOKUP = buildLookupMap();

export function resolveCategoryCode(raw: string): MerchantCategoryCode | null {
  const cleaned = String(raw ?? "").trim().toLowerCase();
  if (!cleaned) return null;
  return CATEGORY_LOOKUP.get(cleaned) ?? null;
}

export function isValidCategory(raw: string): boolean {
  return resolveCategoryCode(raw) !== null;
}

export function normalizeCategoryOrKeepRaw(raw: string): string {
  const trimmed = String(raw ?? "").trim();
  const resolved = resolveCategoryCode(trimmed);
  return resolved ?? trimmed;
}

export function getCategoryLabel(
  codeOrRaw: string,
  locale: LocaleCode
): string {
  const resolved = resolveCategoryCode(codeOrRaw);
  if (!resolved) {
    return codeOrRaw;
  }
  return CATEGORY_LABELS[resolved][locale] ?? CATEGORY_LABELS[resolved].id;
}

export function getCategoryListboxOptions(
  locale: LocaleCode
): Array<{ value: MerchantCategoryCode; label: string }> {
  return CATEGORY_CODES.map((code) => ({
    value: code,
    label: CATEGORY_LABELS[code][locale] ?? CATEGORY_LABELS[code].id,
  }));
}

export function getAllowedCategoryNames(locale: LocaleCode): string[] {
  return CATEGORY_CODES.map(
    (code) => CATEGORY_LABELS[code][locale] ?? CATEGORY_LABELS[code].id
  );
}

function editDistance(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length];
}

export function suggestClosestCategory(
  raw: string,
  locale: LocaleCode
): string | null {
  const needle = String(raw ?? "").trim().toLowerCase();
  if (!needle) return null;

  let bestCode: MerchantCategoryCode | null = null;
  let bestScore = Infinity;

  for (const code of CATEGORY_CODES) {
    const candidates = [
      code,
      CATEGORY_LABELS[code][locale],
      CATEGORY_LABELS[code].id,
      CATEGORY_LABELS[code].en,
    ];
    for (const candidate of candidates) {
      const norm = candidate.toLowerCase();
      if (norm.includes(needle) || needle.includes(norm.split(" ")[0])) {
        const dist = Math.abs(norm.length - needle.length) * 0.4;
        if (dist < bestScore) {
          bestScore = dist;
          bestCode = code;
        }
      } else {
        const dist = editDistance(needle, norm);
        if (dist < bestScore && dist <= Math.max(4, Math.floor(norm.length * 0.45))) {
          bestScore = dist;
          bestCode = code;
        }
      }
    }
  }

  return bestCode
    ? CATEGORY_LABELS[bestCode][locale] ?? CATEGORY_LABELS[bestCode].id
    : null;
}
