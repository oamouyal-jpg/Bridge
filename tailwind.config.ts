import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      colors: {
        bridge: {
          cream: "#f7f8fa",
          sand: "#eef1f4",
          mist: "#e2e6eb",
          stone: "#5b6573",
          ink: "#111827",
          sage: "#0f766e",
          sageMuted: "#3f7f78",
          blush: "#cbd5e1",
          warn: "#b45309",
          honey: "#f0f7f6",
          peach: "#d5ebe8",
          clay: "#374151",
        },
      },
      keyframes: {
        "bridge-drift-slow": {
          "0%, 100%": { transform: "scale(1.04) translate(0, 0)" },
          "50%": { transform: "scale(1.07) translate(-0.6%, 0.4%)" },
        },
        "bridge-glow": {
          "0%, 100%": { opacity: "0.5", transform: "translate(0, 0) scale(1)" },
          "50%": { opacity: "0.82", transform: "translate(4%, 3%) scale(1.06)" },
        },
        "bridge-glow-alt": {
          "0%, 100%": { opacity: "0.45", transform: "translate(0, 0) scale(1)" },
          "50%": { opacity: "0.75", transform: "translate(-3%, -2%) scale(1.05)" },
        },
        "bridge-float": {
          "0%, 100%": { opacity: "0.35", transform: "translate(-50%, 0) scale(1)" },
          "50%": { opacity: "0.55", transform: "translate(-50%, -4%) scale(1.04)" },
        },
      },
      animation: {
        "bridge-drift-slow": "bridge-drift-slow 28s ease-in-out infinite",
        "bridge-glow": "bridge-glow 22s ease-in-out infinite",
        "bridge-glow-alt": "bridge-glow-alt 26s ease-in-out infinite 3s",
        "bridge-float": "bridge-float 18s ease-in-out infinite 1s",
      },
      boxShadow: {
        bridge:
          "0 1px 2px rgba(17, 24, 39, 0.04), 0 4px 16px -6px rgba(17, 24, 39, 0.08)",
        "bridge-lift":
          "0 2px 6px rgba(17, 24, 39, 0.05), 0 16px 40px -16px rgba(17, 24, 39, 0.14)",
        "bridge-inset": "inset 0 1px 2px rgba(17, 24, 39, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
