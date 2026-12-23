/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        brand: {
          50: "#fdf2f8",
          100: "#fce7f3",
          200: "#fbcfe8",
          300: "#f9a8d4",
          400: "#f77737",
          500: "#e1306c",
          600: "#c13584",
          700: "#833ab4",
          800: "#6b2896",
          900: "#4c1b6e",
          950: "#240a36",
          purple: "#833ab4",
          pink: "#c13584",
          rose: "#e1306c",
          orange: "#f77737",
          gold: "#fcaf45",
        },
        canvas: {
          light: "#fdf6f9",
          dark: "#0b050f",
        },
        surface: {
          light: "#ffffff",
          dark: "#150b1c",
          elevated: "#1e1028",
        },
        ink: {
          light: "#22102b",
          mutedLight: "#765474",
          dark: "#fff7fb",
          mutedDark: "#c9adc4",
        },
        line: {
          light: "#f0dce8",
          dark: "#341b44",
        },
      },
      boxShadow: {
        card: "0 1px 0 rgba(252, 175, 69, 0.08) inset, 0 18px 42px -22px rgba(0, 0, 0, 0.85), 0 0 26px -16px rgba(225, 48, 108, 0.35)",
        elevated:
          "0 1px 0 rgba(252, 175, 69, 0.14) inset, 0 26px 64px -24px rgba(0, 0, 0, 0.92), 0 0 40px -14px rgba(193, 53, 132, 0.42)",
        glow: "0 0 0 1px rgba(247, 119, 55, 0.36), 0 12px 34px -8px rgba(225, 48, 108, 0.65)",
      },
    },
  },
  plugins: [],
};
