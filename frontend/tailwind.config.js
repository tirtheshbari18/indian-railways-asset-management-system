/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        rail: {
          navy: "#0F2942",
          steel: "#1D4E89",
          amber: "#D97706",
          crimson: "#B91C1C",
        },
      },
    },
  },
  plugins: [],
};
