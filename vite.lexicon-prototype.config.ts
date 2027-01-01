import { cpSync } from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vite";

const root = path.resolve(__dirname, "prototypes/lexicon");
const outDir = path.resolve(__dirname, "dist-lexicon-prototype");

/**
 * Builds the Lexicon section as a folder that opens by double-clicking index.html.
 * Browsers refuse module scripts from file://, so the page loads one classic script.
 */
export default defineConfig({
  root,
  base: "./",
  publicDir: false,
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: {
    outDir,
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    rollupOptions: { output: { format: "iife", inlineDynamicImports: true } },
  },
  plugins: [
    react(),
    {
      name: "lexicon-prototype-files",
      transformIndexHtml: {
        order: "post",
        handler: (html: string) => html
          .replace(/<script type="module" crossorigin/g, "<script defer")
          .replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
      },
      closeBundle() {
        cpSync(path.resolve(__dirname, "public/lexicon"), path.join(outDir, "lexicon"), { recursive: true });
      },
    },
  ],
});
