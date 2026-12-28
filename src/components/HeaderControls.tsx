"use client";

import React from "react";
import { useAppPreferences } from "@/context/AppPreferencesContext";
import { LOCALE_OPTIONS } from "@/lib/i18n";
import type { LocaleCode } from "@/types/merchant";
import { Listbox } from "@/components/ui/Listbox";
import { GlobeIcon, MoonIcon, SunIcon } from "@/components/Icons";

interface HeaderControlsProps {
  onDarkHeader?: boolean;
}

export function HeaderControls({ onDarkHeader = true }: HeaderControlsProps) {
  const { locale, setLocale, theme, toggleTheme, t } = useAppPreferences();

  const langOptions = LOCALE_OPTIONS.map((item) => ({
    value: item.code,
    label: item.shortLabel,
    secondary: item.nativeName,
  }));

  return (
    <div className="flex items-center gap-2">
      <Listbox<LocaleCode>
        ariaLabel={t.languageLabel}
        value={locale}
        onChange={setLocale}
        options={langOptions}
        menuAlign="right"
        compact
        onDarkHeader={onDarkHeader}
        leadingIcon={<GlobeIcon className="h-4 w-4" />}
        className="w-[88px] sm:w-[96px]"
        triggerClassName="min-h-[40px]"
        menuClassName="min-w-[196px]"
      />
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === "light" ? t.toggleThemeDark : t.toggleThemeLight}
        title={theme === "light" ? t.toggleThemeDark : t.toggleThemeLight}
        className={`inline-flex h-[40px] w-[40px] items-center justify-center rounded-control border transition-colors ${
          onDarkHeader
            ? "border-[#6B8DB8] bg-[#10305C] text-white hover:bg-[#173E73]"
            : "border-line-strong bg-surface text-ink-primary hover:bg-subtle"
        }`}
      >
        {theme === "light" ? (
          <MoonIcon className="h-4 w-4" />
        ) : (
          <SunIcon className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}
