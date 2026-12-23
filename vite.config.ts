import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  // The router plugin has to run before React's.
  plugins: [tanstackRouter({ target: "react" }), react(), tailwindcss()],
});
