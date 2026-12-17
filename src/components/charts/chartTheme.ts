// Raw colour values for Recharts (SVG attributes can't use CSS variables
// reliably). Keep in sync with the @theme tokens in src/app/globals.css.
export const chartTheme = {
  line: "#2DD4BF", // --color-accent
  surface: "#171B22", // --color-surface (chart sits on a card)
  grid: "#262C36", // --color-line
  axisText: "#8A93A0", // --color-subtle
  labelText: "#F2F4F7", // --color-fg
  mutedText: "#A3ACB9", // --color-muted
  cursor: "#333B47", // --color-line-strong
  fontFamily: "var(--font-inter), system-ui, sans-serif",
} as const;
