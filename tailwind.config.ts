import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#141416",
        panel: "#1c1c20",
        panel2: "#23232a",
        line: "#2e2e36",
        muted: "#8b8b97",
        // Brand tokens live in src/app/globals.css (:root); change them there.
        accent: "rgb(var(--accent) / <alpha-value>)",
        primary: { DEFAULT: "rgb(var(--primary) / <alpha-value>)", hover: "rgb(var(--primary-hover) / <alpha-value>)", active: "rgb(var(--primary-active) / <alpha-value>)" },
        secondary: "rgb(var(--secondary) / <alpha-value>)",
      },
    },
  },
  plugins: [],
};
export default config;
