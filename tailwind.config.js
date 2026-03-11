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
        primary: "#8BA390",
        "primary-dark": "#718976",
        "background-light": "#f4f1ea",
        "background-dark": "#e8e2d1",
        "accent-red": "#d6a278",
        "accent-yellow": "#d2c9b3",
        "card-dark": "#e8e2d1",
        "surface-dark": "#d2c9b3",
        "surface-light": "#f4f1ea",
        "text-muted": "#7a756b",
        "text-main": "#3d3830",
        "border-main": "#d2c9b3"
      },
    },
  },
  plugins: [],
};
