import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: "hsl(var(--card))",
        border: "hsl(var(--border))",
        primary: "hsl(var(--primary))",
        muted: "hsl(var(--muted))",
        danger: "hsl(var(--danger))",
        success: "hsl(var(--success))"
      },
      fontFamily: {
        sans: ["Sora", "ui-sans-serif", "system-ui"]
      },
      boxShadow: {
        panel: "0 0 0 1px rgba(255,255,255,0.08), 0 20px 40px rgba(0,0,0,0.35)"
      }
    }
  },
  plugins: []
} satisfies Config;
