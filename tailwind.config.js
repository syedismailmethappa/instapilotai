/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f4f1ff",
          100: "#edeaff",
          200: "#ddd6fe",
          300: "#c4b5fd",
          400: "#a78bfa",
          500: "#6d5efc",
          600: "#5846e8",
          700: "#4938c8",
          800: "#3730a3",
          900: "#1d163f",
          950: "#140e2d",
        },
      },
    },
  },
  plugins: [],
};
