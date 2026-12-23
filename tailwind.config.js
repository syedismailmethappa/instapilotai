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
          50: "#f0fdf4",
          100: "#dcfce7",
          200: "#bbf7d0",
          300: "#86efac",
          400: "#4ade80",
          500: "#22c55e",
          600: "#16a34a",
          700: "#15803d",
          800: "#166534",
          900: "#14532d",
          950: "#052e16",
        },
        lime: {
          300: "#bef264",
          400: "#a3e635",
          500: "#84cc16",
          600: "#65a30d",
        },
        canvas: {
          light: "#f2f8f4",
          dark: "#040b07",
        },
        surface: {
          light: "#ffffff",
          dark: "#0b1710",
          elevated: "#112218",
        },
        ink: {
          light: "#0f2417",
          mutedLight: "#5b7a67",
          dark: "#f2faf4",
          mutedDark: "#8cb39b",
        },
        line: {
          light: "#dce9e0",
          dark: "#1e3a2a",
        },
      },
      boxShadow: {
        card: "0 1px 0 rgba(163, 230, 53, 0.08) inset, 0 18px 42px -22px rgba(0, 0, 0, 0.85), 0 0 24px -16px rgba(22, 163, 74, 0.35)",
        elevated:
          "0 1px 0 rgba(217, 249, 157, 0.14) inset, 0 26px 64px -24px rgba(0, 0, 0, 0.92), 0 0 38px -14px rgba(22, 163, 74, 0.4)",
        glow: "0 0 0 1px rgba(163, 230, 53, 0.34), 0 12px 34px -8px rgba(22, 163, 74, 0.65)",
      },
    },
  },
  plugins: [],
};
