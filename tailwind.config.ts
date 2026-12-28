import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        subtle: "var(--bg-subtle)",
        "brand-primary": "var(--brand-primary)",
        "brand-primary-hover": "var(--brand-primary-hover)",
        "brand-on-primary": "var(--brand-on-primary)",
        "brand-navy": "var(--brand-navy-accent)",
        "brand-gold": "var(--brand-gold)",
        "brand-gold-ink": "var(--brand-gold-ink)",
        "brand-on-gold": "var(--brand-on-gold)",
        "ink-primary": "var(--text-primary)",
        "ink-secondary": "var(--text-secondary)",
        "ink-muted": "var(--text-muted)",
        "line-strong": "var(--border-strong)",
        "line-subtle": "var(--border-subtle)",
        "status-success-bg": "var(--status-success-bg)",
        "status-success-ink": "var(--status-success-ink)",
        "status-success-border": "var(--status-success-border)",
        "status-warn-bg": "var(--status-warn-bg)",
        "status-warn-ink": "var(--status-warn-ink)",
        "status-warn-border": "var(--status-warn-border)",
        "status-danger-bg": "var(--status-danger-bg)",
        "status-danger-ink": "var(--status-danger-ink)",
        "status-danger-border": "var(--status-danger-border)",
        destructive: "var(--action-destructive)",
        "destructive-hover": "var(--action-destructive-hover)",
        "on-destructive": "var(--on-destructive)",
      },
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        control: "6px",
        panel: "10px",
      },
      boxShadow: {
        float: "var(--shadow-float)",
        dialog: "var(--shadow-dialog)",
      },
    },
  },
  plugins: [],
};

export default config;
