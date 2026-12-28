"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { Merchant, MerchantStatus } from "@/types/merchant";
import { useAppPreferences } from "@/context/AppPreferencesContext";
import { isValidCoordinate } from "@/lib/geo";
import {
  getCategoryListboxOptions,
  resolveCategoryCode,
  type MerchantCategoryCode,
} from "@/lib/categories";
import { Listbox } from "@/components/ui/Listbox";
import { CloseIcon, WarningIcon } from "@/components/Icons";

const MiniMapPinPicker = dynamic(
  () => import("@/components/backoffice/MiniMapPinPicker"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[200px] items-center justify-center rounded-control border border-line-strong bg-subtle text-xs text-ink-secondary">
        Loading map picker...
      </div>
    ),
  }
);

interface MerchantFormModalProps {
  initialMerchant: Merchant | null;
  extraColumns: string[];
  existingIds: string[];
  onSave: (merchant: Merchant) => void;
  onClose: () => void;
}

export function MerchantFormModal({
  initialMerchant,
  extraColumns,
  existingIds,
  onSave,
  onClose,
}: MerchantFormModalProps) {
  const { locale, theme, t } = useAppPreferences();
  const isEditing = Boolean(initialMerchant);
  const initialResolvedCategory = initialMerchant
    ? resolveCategoryCode(initialMerchant.category)
    : "food_beverage";

  const [id, setId] = useState(
    initialMerchant?.id ??
      `LM-${String(existingIds.length + 1).padStart(3, "0")}`
  );
  const [name, setName] = useState(initialMerchant?.name ?? "");
  const [category, setCategory] = useState<MerchantCategoryCode>(
    initialResolvedCategory ?? "food_beverage"
  );
  const [city, setCity] = useState(initialMerchant?.city ?? "Jakarta Selatan");
  const [address, setAddress] = useState(initialMerchant?.address ?? "");
  const [operatingHours, setOperatingHours] = useState(
    initialMerchant?.operatingHours ?? "09:00 - 21:00"
  );
  const [phone, setPhone] = useState(initialMerchant?.phone ?? "");
  const [paymentMethods, setPaymentMethods] = useState(
    initialMerchant?.paymentMethods ?? "QRIS Livin', EDC Mandiri"
  );
  const [status, setStatus] = useState<MerchantStatus>(
    initialMerchant?.status ?? "active"
  );
  const [latitude, setLatitude] = useState(
    String(initialMerchant?.latitude ?? -6.2088)
  );
  const [longitude, setLongitude] = useState(
    String(initialMerchant?.longitude ?? 106.8224)
  );
  const [extraFields, setExtraFields] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    extraColumns.forEach((col) => {
      init[col] = initialMerchant?.extraFields?.[col] ?? "";
    });
    return init;
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const parsedLat = Number.parseFloat(latitude);
  const parsedLng = Number.parseFloat(longitude);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    const cleanId = id.trim();
    if (
      !cleanId ||
      !name.trim() ||
      !category.trim() ||
      !address.trim() ||
      !isValidCoordinate(parsedLat, parsedLng)
    ) {
      setErrorMsg(t.formValidationError);
      return;
    }

    if (!isEditing && existingIds.includes(cleanId)) {
      setErrorMsg(`ID "${cleanId}" sudah digunakan. Gunakan ID lain.`);
      return;
    }

    onSave({
      id: cleanId,
      name: name.trim(),
      category: category.trim(),
      city: city.trim(),
      address: address.trim(),
      operatingHours: operatingHours.trim(),
      phone: phone.trim(),
      paymentMethods: paymentMethods.trim(),
      status,
      latitude: parsedLat,
      longitude: parsedLng,
      extraFields,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#081426]/65 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="merchant-modal-title"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-line-strong bg-surface shadow-dialog">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line-subtle px-5 py-4">
          <h2
            id="merchant-modal-title"
            className="text-lg font-bold text-ink-primary"
          >
            {isEditing ? t.formEditTitle : t.formAddTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.formCancelBtn}
            className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-control border border-line-subtle text-ink-secondary hover:bg-subtle hover:text-ink-primary"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="m-id" className="mb-1 block text-xs font-semibold text-ink-secondary">
                {t.formId} *
              </label>
              <input
                id="m-id"
                type="text"
                required
                disabled={isEditing}
                value={id}
                onChange={(e) => setId(e.target.value)}
                className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 font-mono text-sm text-ink-primary disabled:bg-subtle disabled:text-ink-muted"
              />
            </div>

            <Listbox<MerchantStatus>
              label={t.formStatus}
              ariaLabel={t.formStatus}
              value={status}
              onChange={setStatus}
              options={[
                { value: "active", label: t.activeBadge },
                { value: "inactive", label: t.inactiveBadge },
              ]}
            />

            <div className="sm:col-span-2">
              <label htmlFor="m-name" className="mb-1 block text-xs font-semibold text-ink-secondary">
                {t.formName} *
              </label>
              <input
                id="m-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama toko atau cabang merchant"
                className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted"
              />
            </div>

            <div>
              <Listbox<MerchantCategoryCode>
                label={`${t.formCategory} *`}
                ariaLabel={t.formCategory}
                value={category}
                onChange={setCategory}
                options={getCategoryListboxOptions(locale)}
              />
              {initialMerchant && !initialResolvedCategory && (
                <p className="mt-1 text-[11px] font-semibold text-status-warn-ink">
                  Nilai sebelumnya &quot;{initialMerchant.category}&quot; tidak terdaftar. Pilih kategori resmi dari daftar di atas.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="m-city" className="mb-1 block text-xs font-semibold text-ink-secondary">
                {t.formCity}
              </label>
              <input
                id="m-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Jakarta Selatan"
                className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="m-address" className="mb-1 block text-xs font-semibold text-ink-secondary">
                {t.formAddress} *
              </label>
              <input
                id="m-address"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Jend. Sudirman Kav. ..."
                className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted"
              />
            </div>

            <div>
              <label htmlFor="m-hours" className="mb-1 block text-xs font-semibold text-ink-secondary">
                {t.formHours}
              </label>
              <input
                id="m-hours"
                type="text"
                value={operatingHours}
                onChange={(e) => setOperatingHours(e.target.value)}
                placeholder="09:00 - 21:00"
                className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted"
              />
            </div>

            <div>
              <label htmlFor="m-phone" className="mb-1 block text-xs font-semibold text-ink-secondary">
                {t.formPhone}
              </label>
              <input
                id="m-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="021-5790xxxx"
                className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="m-pay" className="mb-1 block text-xs font-semibold text-ink-secondary">
                {t.formPayments}
              </label>
              <input
                id="m-pay"
                type="text"
                value={paymentMethods}
                onChange={(e) => setPaymentMethods(e.target.value)}
                placeholder="QRIS Livin', EDC Mandiri"
                className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted"
              />
            </div>

            {/* Coordinate Inputs + Interactive Mini Map Pin Picker */}
            <div className="sm:col-span-2 space-y-2 rounded-panel border border-line-subtle bg-subtle p-3.5">
              <p className="text-xs font-medium text-ink-secondary">
                {t.formPinPickerHint}
              </p>
              <MiniMapPinPicker
                latitude={parsedLat}
                longitude={parsedLng}
                theme={theme}
                onChange={(lat, lng) => {
                  setLatitude(String(lat));
                  setLongitude(String(lng));
                }}
              />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="m-lat" className="mb-1 block text-xs font-semibold text-ink-secondary">
                    {t.formLatitude} *
                  </label>
                  <input
                    id="m-lat"
                    type="number"
                    step="any"
                    required
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 font-mono text-xs text-ink-primary tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="m-lng" className="mb-1 block text-xs font-semibold text-ink-secondary">
                    {t.formLongitude} *
                  </label>
                  <input
                    id="m-lng"
                    type="number"
                    step="any"
                    required
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 font-mono text-xs text-ink-primary tabular-nums"
                  />
                </div>
              </div>
            </div>

            {extraColumns.length > 0 && (
              <div className="sm:col-span-2 space-y-3 border-t border-line-subtle pt-3">
                <p className="text-xs font-bold text-ink-primary">
                  {t.boExtraColHeading}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {extraColumns.map((col) => (
                    <div key={col}>
                      <label
                        htmlFor={`m-extra-${col}`}
                        className="mb-1 block text-xs font-semibold text-ink-secondary"
                      >
                        {col}
                      </label>
                      <input
                        id={`m-extra-${col}`}
                        type="text"
                        value={extraFields[col] ?? ""}
                        onChange={(e) =>
                          setExtraFields((prev) => ({
                            ...prev,
                            [col]: e.target.value,
                          }))
                        }
                        className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink-primary"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-control border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-xs font-semibold text-status-danger-ink"
            >
              <WarningIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line-subtle pt-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center rounded-control border border-line-strong bg-surface px-4 text-sm font-semibold text-ink-primary hover:bg-subtle"
            >
              {t.formCancelBtn}
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center rounded-control bg-brand-primary px-5 text-sm font-bold text-brand-on-primary hover:bg-brand-primary-hover"
            >
              {t.formSaveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
