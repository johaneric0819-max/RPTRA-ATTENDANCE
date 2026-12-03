/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,jsx}",
    "./src/components/**/*.{js,jsx}",
    "./src/app/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#060D1A",
          900: "#0B1528",
          850: "#0F1D36",
          800: "#152544",
          700: "#1E345D",
          600: "#2B487B",
        },
        emerald: {
          500: "#10B981",
          600: "#059669",
        },
        teal: {
          500: "#14B8A6",
          600: "#0D9488",
        },
      },
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "Inter",
          "Segoe UI",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        mono: ["JetBrains Mono", "Consolas", "ui-monospace", "monospace"],
      },
      boxShadow: {
        soft: "0 2px 10px -2px rgba(11, 21, 40, 0.06), 0 1px 4px -1px rgba(11, 21, 40, 0.04)",
        card: "0 4px 20px -2px rgba(11, 21, 40, 0.07), 0 1px 4px -1px rgba(11, 21, 40, 0.04)",
      },
    },
  },
  plugins: [],
};
