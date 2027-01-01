import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const rootDir = __dirname;
const repoRoot = path.resolve(rootDir, "..");

export default defineConfig({
  root: rootDir,
  base: "./",
  plugins: [react()],
  css: {
    postcss: path.join(rootDir, "postcss.config.mjs"),
  },
  resolve: {
    alias: [
      {
        find: /^next\/link$/,
        replacement: path.join(rootDir, "src/shims/next/link.tsx"),
      },
      {
        find: /^next\/navigation$/,
        replacement: path.join(rootDir, "src/shims/next/navigation.ts"),
      },
      {
        find: /^next\/dynamic$/,
        replacement: path.join(rootDir, "src/shims/next/dynamic.tsx"),
      },
      {
        find: /^@\/lib\/actions\/(.*)$/,
        replacement: path.join(rootDir, "src/shims/actions/$1.ts"),
      },
      {
        find: /^@\/(.*)$/,
        replacement: path.join(repoRoot, "src/$1"),
      },
    ],
  },
  build: {
    outDir: "www",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react/") || id.includes("node_modules/react-dom/")) {
            return "vendor-react";
          }
          if (id.includes("node_modules/leaflet/")) {
            return "vendor-leaflet";
          }
          if (id.includes("spanishProvincesMunicipalities.json")) {
            return "data-spanish-locations";
          }
          return undefined;
        },
      },
    },
  },
});
