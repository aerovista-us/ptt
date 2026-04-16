import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        frontier: {
          bg: "#05070b",
          "bg-2": "#0a0e14",
          panel: "#0d121a",
          "panel-2": "#101826",
          line: "#1d2b3e",
          text: "#e9f3ff",
          muted: "#8ea1b9",
          accent: "#4ce5ba",
          "accent-2": "#7ba8ff",
          danger: "#ff5c74",
          warn: "#ffc95f",
          ok: "#3be18d",
        },
      },
      boxShadow: {
        frontier: "0 20px 40px rgba(0,0,0,.35)",
      },
      borderRadius: {
        frontier: "22px",
      },
    },
  },
  plugins: [],
};

export default config;
