"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "@/components/Icons";

export interface ListboxOption<T extends string> {
  value: T;
  label: string;
  secondary?: string;
}

interface ListboxProps<T extends string> {
  label?: string;
  ariaLabel: string;
  value: T;
  onChange: (value: T) => void;
  options: Array<ListboxOption<T>>;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  menuAlign?: "left" | "right";
  leadingIcon?: React.ReactNode;
  compact?: boolean;
  onDarkHeader?: boolean;
  disabled?: boolean;
}

export function Listbox<T extends string>({
  label,
  ariaLabel,
  value,
  onChange,
  options,
  className = "",
  triggerClassName = "",
  menuClassName = "",
  menuAlign = "left",
  leadingIcon,
  compact = false,
  onDarkHeader = false,
  disabled = false,
}: ListboxProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value)
    )
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();
  const labelId = useId();

  const selectedOption =
    options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  const openMenu = () => {
    if (disabled) return;
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  const commitIndex = (idx: number) => {
    const chosen = options[idx];
    if (!chosen) return;
    onChange(chosen.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      commitIndex(activeIndex);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  const surfaceStyles = onDarkHeader
    ? "bg-[#10305C] text-white border-[#6B8DB8] hover:bg-[#173E73]"
    : "bg-surface text-ink-primary border-line-strong hover:bg-subtle";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <span
          id={labelId}
          className="mb-1.5 block text-xs font-semibold text-ink-secondary"
        >
          {label}
        </span>
      )}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={label ? undefined : ariaLabel}
        aria-labelledby={label ? labelId : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-control border text-left transition-colors ${
          compact ? "min-h-[40px] px-2.5 py-1.5 text-sm" : "min-h-[44px] px-3 py-2 text-sm"
        } font-medium ${surfaceStyles} disabled:opacity-55 ${triggerClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {leadingIcon && <span className="shrink-0">{leadingIcon}</span>}
          <span className="truncate">{selectedOption?.label}</span>
        </span>
        <ChevronDownIcon
          className={`h-4 w-4 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute z-50 mt-1.5 max-h-64 min-w-[180px] overflow-auto rounded-panel border border-line-strong bg-surface p-1 shadow-float ${
            menuAlign === "right" ? "right-0" : "left-0"
          } ${menuClassName || "w-full"}`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === activeIndex;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => commitIndex(idx)}
                className={`flex min-h-[40px] items-center justify-between gap-2 rounded-control px-2.5 py-2 text-sm transition-colors ${
                  isSelected
                    ? "bg-subtle font-semibold text-ink-primary"
                    : isActive
                      ? "bg-subtle text-ink-primary"
                      : "text-ink-primary"
                }`}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{opt.label}</span>
                  {opt.secondary && (
                    <span className="truncate text-xs text-ink-muted">
                      {opt.secondary}
                    </span>
                  )}
                </span>
                {isSelected && (
                  <CheckIcon className="h-4 w-4 shrink-0 text-brand-primary" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
