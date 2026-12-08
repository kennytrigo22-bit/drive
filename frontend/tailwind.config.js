import typography from "@tailwindcss/typography";

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          light: "#FAFAF9",
          DEFAULT: "#F5F5F3",
          dark: "#15171A",
          "dark-elevated": "#1C1F22",
        },
        ink: {
          DEFAULT: "#1C1F22",
          muted: "#5B5F63",
          inverted: "#F5F5F3",
        },
        brand: {
          50: "#E8F3EC",
          100: "#C7E3D1",
          300: "#5FA97F",
          500: "#0B5D3B",
          600: "#094C31",
          700: "#073B26",
          accent: "#1FA862",
        },
        border: {
          light: "#E5E5E2",
          dark: "#2A2D30",
        },
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
      },
      borderRadius: {
        xl: "14px",
        "2xl": "20px",
      },
    },
  },
  plugins: [typography],
};
