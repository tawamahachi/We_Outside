/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: "#13ec5b",
        "primary-dark": "#0ea640",
        "background-light": "#f6f8f6",
        "background-dark": "#112217",
        "accent-red": "#ce1126",
        "accent-yellow": "#fcd116",
        "card-dark": "#193322",
        "surface-dark": "#1a2f23",
        "surface-light": "#ffffff",
        "text-muted": "#92c9a4",
      },
    },
  },
  plugins: [],
};
