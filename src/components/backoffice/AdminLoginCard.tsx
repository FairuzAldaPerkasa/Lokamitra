"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAppPreferences } from "@/context/AppPreferencesContext";
import { LokaMitraLogo } from "@/components/LokaMitraLogo";
import { HeaderControls } from "@/components/HeaderControls";
import {
  EyeIcon,
  EyeOffIcon,
  ShieldIcon,
  WarningIcon,
} from "@/components/Icons";

interface AdminLoginCardProps {
  onSuccess: () => void;
}

export function AdminLoginCard({ onSuccess }: AdminLoginCardProps) {
  const { t } = useAppPreferences();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        setErrorMsg(t.loginErrorInvalid);
        setSubmitting(false);
        return;
      }
      setPassword("");
      onSuccess();
    } catch {
      setErrorMsg(t.loginErrorNetwork);
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex h-[62px] items-center justify-between gap-3 border-b-2 border-[#FFB700] bg-[#003D79] px-4">
        <Link href="/" className="shrink-0">
          <LokaMitraLogo onDarkHeader />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center rounded-control border border-[#6B8DB8] bg-[#10305C] px-3 text-xs font-semibold text-white hover:bg-[#173E73] sm:text-sm"
          >
            {t.navFrontoffice}
          </Link>
          <HeaderControls onDarkHeader />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md rounded-panel border border-line-strong bg-surface p-6 shadow-float sm:p-7">
          <div className="flex items-center gap-2.5 text-brand-primary">
            <ShieldIcon className="h-6 w-6 shrink-0" />
            <h1 className="text-xl font-bold tracking-tight text-ink-primary">
              {t.loginTitle}
            </h1>
          </div>
          <p className="mt-2 text-sm text-ink-secondary">{t.loginDesc}</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-semibold text-ink-secondary"
              >
                {t.loginPasswordLabel}
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.loginPasswordPlaceholder}
                  className="min-h-[44px] w-full rounded-control border border-line-strong bg-surface pl-3 pr-11 text-sm text-ink-primary placeholder:text-ink-muted"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? t.loginHidePassword : t.loginShowPassword
                  }
                  className="absolute right-1.5 top-1/2 inline-flex h-[36px] w-[36px] -translate-y-1/2 items-center justify-center rounded-control text-ink-secondary hover:bg-subtle hover:text-ink-primary"
                >
                  {showPassword ? (
                    <EyeOffIcon className="h-4 w-4" />
                  ) : (
                    <EyeIcon className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-control border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-xs font-semibold text-status-danger-ink"
              >
                <WarningIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-control bg-brand-primary px-4 text-sm font-bold text-brand-on-primary transition-colors hover:bg-brand-primary-hover disabled:opacity-60"
            >
              {submitting ? t.loginSubmitting : t.loginSubmit}
            </button>
          </form>

          <div className="mt-5 border-t border-line-subtle pt-4 text-center">
            <Link
              href="/"
              className="text-xs font-semibold text-ink-secondary underline underline-offset-4 hover:text-ink-primary"
            >
              {t.loginBackLink}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
