"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { LocaleCode, ThemeMode } from "@/types/merchant";
import { getDictionary, type Dictionary } from "@/lib/i18n";

interface AppPreferencesValue {
  locale: LocaleCode;
  setLocale: (locale: LocaleCode) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  t: Dictionary;
}

const AppPreferencesContext = createContext<AppPreferencesValue | null>(null);

const VALID_LOCALES: LocaleCode[] = ["id", "en", "zh", "ja", "ko"];

export function AppPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<LocaleCode>("id");
  const [theme, setThemeState] = useState<ThemeMode>("light");

  useEffect(() => {
    try {
      const savedLocale = localStorage.getItem("lokamitra-locale") as LocaleCode | null;
      if (savedLocale && VALID_LOCALES.includes(savedLocale)) {
        setLocaleState(savedLocale);
        document.documentElement.lang = savedLocale;
      }

      const savedTheme = localStorage.getItem("lokamitra-theme") as ThemeMode | null;
      if (savedTheme === "dark" || savedTheme === "light") {
        setThemeState(savedTheme);
        document.documentElement.dataset.theme = savedTheme;
      } else {
        const attrTheme = document.documentElement.dataset.theme;
        if (attrTheme === "dark" || attrTheme === "light") {
          setThemeState(attrTheme);
        }
      }
    } catch {
      // Ignore storage access errors in private browsing
    }
  }, []);

  const setLocale = (nextLocale: LocaleCode) => {
    setLocaleState(nextLocale);
    document.documentElement.lang = nextLocale;
    try {
      localStorage.setItem("lokamitra-locale", nextLocale);
    } catch {
      // Ignore storage errors
    }
  };

  const setTheme = (nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    try {
      localStorage.setItem("lokamitra-theme", nextTheme);
    } catch {
      // Ignore storage errors
    }
  };

  const toggleTheme = () => {
    setTheme(theme === "light" ? "dark" : "light");
  };

  const value: AppPreferencesValue = {
    locale,
    setLocale,
    theme,
    setTheme,
    toggleTheme,
    t: getDictionary(locale),
  };

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesValue {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error("useAppPreferences must be used inside AppPreferencesProvider");
  }
  return ctx;
}
