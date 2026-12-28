import React from "react";

interface LokaMitraLogoProps {
  compact?: boolean;
  onDarkHeader?: boolean;
}

export function LokaMitraLogo({
  compact = false,
  onDarkHeader = false,
}: LokaMitraLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Sovereign Navy pin anchor */}
        <path
          d="M18 3C11.1 3 5.5 8.5 5.5 15.3C5.5 23.6 15.1 31.8 17.2 33.4C17.67 33.76 18.33 33.76 18.8 33.4C20.9 31.8 30.5 23.6 30.5 15.3C30.5 8.5 24.9 3 18 3Z"
          fill={onDarkHeader ? "#163B6E" : "#003D79"}
          stroke={onDarkHeader ? "#FFB700" : "none"}
          strokeWidth={onDarkHeader ? "1.5" : "0"}
        />
        {/* Mandiri-inspired interlocking golden ribbon sweep */}
        <path
          d="M9.8 17.1C12.2 12.2 16.4 10.6 20.1 12.5C22.4 13.7 23.8 13.6 26.2 11.4C24.8 15.9 21.1 18.6 16.8 17.5C14.3 16.9 12.2 17.6 9.8 20.1V17.1Z"
          fill="#FFB700"
        />
        <circle cx="18" cy="15.2" r="2.6" fill="#FFFFFF" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={`text-[17px] font-bold tracking-tight ${
              onDarkHeader ? "text-white" : "text-ink-primary"
            }`}
          >
            Loka<span className={onDarkHeader ? "text-[#FFB700]" : "text-brand-gold-ink"}>Mitra</span>
          </span>
        </span>
      )}
    </span>
  );
}
