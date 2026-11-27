import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // relative URLs so GitHub Pages can serve it from /<repo>/
  build: {
    chunkSizeWarningLimit: 700, // three.js alone is ~590 kB
    rollupOptions: {
      input: ["index.html", "about.html", "blender.html", "touch.html", "bees.html", "ceramics.html"],
    },
  },
});
