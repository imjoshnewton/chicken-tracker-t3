const {
  DARK_VARIANT,
  homesteadBase,
  homesteadColors,
  homesteadRadius,
} = require("./src/lib/theme/tokens.ts");

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["variant", DARK_VARIANT],
  content: [
    // "./pages/**/*.{js,ts,jsx,tsx}",
    // "./components/**/*.{js,ts,jsx,tsx}",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./app/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: homesteadColors,
      borderRadius: homesteadRadius,
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        bar: "0 10px 28px var(--hs-bar-shadow)",
        dialog: "0 24px 60px var(--hs-dialog-shadow)",
      },
      margin: {
        3.5: "-3.5vw",
      },
      padding: {
        15: "3.75rem",
      },
      height: {
        15: "3.75rem",
      },
      screens: {
        pwa: { raw: "(display-mode: standalone)" },
        wide: "780px",
      },
      keyframes: {
        "accordion-down": {
          from: { height: 0 },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: 0 },
        },
        "slide-up": {
          from: { transform: "translateY(100%)", opacity: 0 },
          to: { transform: "translateY(0)", opacity: 1 },
        },
        "fade-in": {
          from: { opacity: 0 },
          to: { opacity: 1 },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "slide-up": "slide-up 0.25s ease-out",
        "fade-in": "fade-in 0.2s ease-out",
      },
    },
  },
  plugins: [
    require("@tailwindcss/typography"),
    require("tailwindcss-animate"),
    ({ addBase }) => addBase(homesteadBase()),
  ],
};
