# LokaMitra Design System and Direction

## Design Read

Reading this as: Cartographic merchant locator and operational data console for Bank Mandiri ecosystem partners and customers, in a Sovereign Banking Cartography visual language, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Taste Preflight

- Domain: Banking and merchant network cartography
- Audience and tone: Everyday customers finding nearby Mandiri-affiliated merchants outdoors on mobile, and operations admins syncing Google Sheets on desktop; calm, clear, authoritative
- Mood: Precise
- Motion depth: Subtle feedback (MOTION 1: hover, focus, active transitions and smooth map flyTo, respecting `prefers-reduced-motion: reduce`)
- Layout family: Full-viewport split explorer (`/` Frontoffice: docked list + WebGL map on desktop, 3-snap bottom sheet + map on mobile) and task-first operational workspace (`/kelola` Kelola Mitra, with redirect from `/backoffice`: data table + staging diff bar + map pin-picker drawer, zero decorative KPI cards or filler charts)
- Reference anchor: Bank Mandiri corporate visual identity (Deep Navy + Gold Ribbon) paired with high-legibility cartographic utility

## Three Dials and Levers

- **ENERGY 2 (Balanced):** Crisp Deep Navy headers, solid Gold primary CTAs with dark navy ink, and clear typographic contrast give authority without visual noise.
- **RHYTHM 2 (Consistent with breaks):** Frontoffice alternates between dense scannable merchant rows and an expanded full-bleed map canvas; Backoffice uses clean horizontal tab navigation separating the data table, data-source manager, and setup guide.
- **MOTION 1 (Calm):** Feedback transitions only (150ms hover/focus/active states, sheet snap transition, and map `flyTo`). No endless loops, pulses, or stacked entrance animations.
- **One focal point per screen:** The interactive merchant map leads on `/`; the staging merchant table and its safety bar lead on `/kelola`.
- **One deliberate accent:** Mandiri Gold (`#FFB700`) marks the key moment (active pin, primary action on dark surfaces, logo ribbon) and never spreads across every border or badge.
- **Identity motif:** Interlocking navy anchor and golden ribbon (echoed in the `LokaMitraLogo` mark, active merchant pin, and brand header stripe).

## Design Decisions (R-31: One-Line Reasons)

- **Color (Navy `#003D79` + Gold `#FFB700`):** Reflects Bank Mandiri's institutional identity while keeping high contrast for outdoor mobile map reading.
- **Theme Toggle (Light default + Dark mode):** Light "Daylight Cartography" serves bright outdoor use; Dark "Night Navigation" reduces glare in low-light driving or office monitoring.
- **Typography (`Plus Jakarta Sans` + `JetBrains Mono`):** `Plus Jakarta Sans` gives crisp, modern Indonesian corporate legibility with tabular numerals (`tabular-nums`) for distances and counts; `JetBrains Mono` is reserved strictly for coordinates, API URLs, and the Google Apps Script code snippet.
- **Border Radius (`6px` controls, `10px` panels/cards, `9999px` only for circular map pin markers and status pills where functionally distinct):** Differentiates inputs, cards, and interactive map pins instead of making every element pill-shaped.
- **Shadows (Selective elevation only):** Only floating map controls, open dropdown listboxes, mobile bottom sheets, and modal dialogs carry soft offset shadows; inline rows and table containers stay flat with hairline borders.
- **Icons (Custom inline SVGs, 1.75px stroke):** Consistent geometric stroke tailored to mapping, banking payments, and spreadsheet operations without generic AI icons (no sparkles, stars, or orbs).
- **No Native `<select>`:** Replaced everywhere with an accessible custom `Listbox` component with keyboard navigation and proper chevron padding.
- **No One-Sided Accent Borders:** Alerts, callouts, and selected rows use full 1px borders and tinted surfaces with an SVG icon plus text label, never a colored left bar alone.

## Verified Palette Tokens

### Light Mode (Daylight Cartography)
- `--bg-canvas`: `#F6F8FB`
- `--bg-surface`: `#FFFFFF`
- `--bg-subtle`: `#EDF2F8`
- `--brand-primary`: `#003D79` (text on fill: `#FFFFFF`)
- `--brand-primary-hover`: `#002D5A`
- `--brand-gold`: `#FFB700` (text on fill: `#081F3D`)
- `--brand-gold-ink`: `#7A4F00` (gold accent text on light surfaces)
- `--text-primary`: `#0B1F3A`
- `--text-secondary`: `#3B516E`
- `--text-muted`: `#526884`
- `--border-strong`: `#758BA6` (interactive boundaries >= 3:1)
- `--border-subtle`: `#D5DFEC` (non-interactive dividers)
- `--status-success-bg`: `#E8F6EE`, `--status-success-ink`: `#0D6832`, `--status-success-border`: `#2B8A52`
- `--status-warn-bg`: `#FFF6E0`, `--status-warn-ink`: `#7A4D00`, `--status-warn-border`: `#B87A00`
- `--status-danger-bg`: `#FDF0F0`, `--status-danger-ink`: `#A61B1B`, `--status-danger-border`: `#C93B3B`
- `--action-destructive`: `#B42318` (text on fill: `#FFFFFF`)

### Dark Mode (Night Navigation)
- `--bg-canvas`: `#081426`
- `--bg-surface`: `#0E1F38`
- `--bg-subtle`: `#152A4A`
- `--brand-primary`: `#FFB700` (text on fill: `#081426`)
- `--brand-primary-hover`: `#FFC833`
- `--brand-navy-accent`: `#23589C` (text on fill: `#FFFFFF`)
- `--brand-gold-ink`: `#FFC940`
- `--text-primary`: `#F2F6FC`
- `--text-secondary`: `#B4C5DC`
- `--text-muted`: `#89A1C0`
- `--border-strong`: `#567399`
- `--border-subtle`: `#1F375B`
- `--status-success-bg`: `#0D2B1F`, `--status-success-ink`: `#6CE09C`, `--status-success-border`: `#2E9B62`
- `--status-warn-bg`: `#2E2208`, `--status-warn-ink`: `#FFD266`, `--status-warn-border`: `#B8861A`
- `--status-danger-bg`: `#341214`, `--status-danger-ink`: `#FF9E9E`, `--status-danger-border`: `#C94A4A`
- `--action-destructive`: `#C92A2A` (text on fill: `#FFFFFF`)

## Languages (Top 5 Aligned with Livin' by Mandiri Global Ecosystem)

1. `id`: Bahasa Indonesia (default)
2. `en`: English
3. `zh`: 简体中文 (Mandarin)
4. `ja`: 日本語 (Japanese)
5. `ko`: 한국어 (Korean)

No flag emoji are used; language labels display native names and ISO codes.
