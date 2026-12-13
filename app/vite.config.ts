import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
    plugins: [react(), tailwindcss(), cloudflare()],
    test: {
        environment: "node",
        include: ["tests/**/*.test.{ts,tsx}"],
    },
    build: {
        chunkSizeWarningLimit: 1500,
        minify: "terser",
        terserOptions: {
            compress: {
                drop_console: true,
                drop_debugger: true,
            },
        },
    },
});
