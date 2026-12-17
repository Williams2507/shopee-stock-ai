import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#1D1D1B", 2: "#3A3A36", 3: "#5C5C56", 4: "#8E8E87" },
        paper: { DEFAULT: "#F4F4F1", 2: "#EDEDE8", 3: "#F7F7F4" },
        line: { DEFAULT: "#E4E4DE", soft: "#EFEFEA", strong: "#C9C9C2" },
        brand: { DEFAULT: "#EE4D2D", soft: "#FDECE8", dark: "#B8351B", deep: "#8A2812", light: "#FF8A6B" },
        ok: { DEFAULT: "#0E7A45", bg: "#E3F5EB", dark: "#0E6B3D", dot: "#12A15B", neon: "#5EE09A" },
        warn: { DEFAULT: "#B26A00", bg: "#FFF4E5", border: "#F3D9A8", text: "#7A4B00" },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-grotesk)", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
