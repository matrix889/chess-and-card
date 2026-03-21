import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Noto Sans", "system-ui", "sans-serif"]
      },
      backgroundImage: {
        "hero-gradient": "radial-gradient(circle at top right, rgba(79,70,229,0.28), rgba(6,182,212,0.1) 38%, rgba(11,16,32,0.96) 72%)"
      },
      boxShadow: {
        glass: "0 8px 30px rgba(15, 23, 42, 0.35)"
      }
    }
  },
  plugins: [tailwindcssAnimate]
};

export default config;
