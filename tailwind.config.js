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
          50: "#f3f1fe",
          100: "#e8e4fd",
          200: "#d4ccfb",
          300: "#b5a6f8",
          400: "#9b8afb",
          500: "#7c5cff",
          600: "#6246ea",
          700: "#4f35cc",
          800: "#3e27a3",
          900: "#2d1b69",
          950: "#170c38",
        },
        canvas: {
          light: "#f4f1fc",
          dark: "#06040d",
        },
        surface: {
          light: "#ffffff",
          dark: "#110b24",
          elevated: "#191136",
        },
        ink: {
          light: "#17152c",
          mutedLight: "#6f688a",
          dark: "#f6f3ff",
          mutedDark: "#a99ec9",
        },
        line: {
          light: "#e6e1f4",
          dark: "#2c1f54",
        },
      },
      boxShadow: {
        card: "0 1px 0 rgba(196, 181, 253, 0.08) inset, 0 18px 42px -22px rgba(0, 0, 0, 0.85), 0 0 24px -16px rgba(124, 58, 237, 0.35)",
        elevated:
          "0 1px 0 rgba(233, 213, 255, 0.16) inset, 0 26px 64px -24px rgba(0, 0, 0, 0.92), 0 0 38px -14px rgba(124, 58, 237, 0.42)",
        glow: "0 0 0 1px rgba(167, 139, 250, 0.34), 0 12px 34px -8px rgba(109, 40, 217, 0.65)",
      },
    },
  },
  plugins: [],
};
