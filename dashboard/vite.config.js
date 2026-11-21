import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const apiTarget = process.env.API_PROXY_TARGET || "http://127.0.0.1:3000";
const apiProxy = { "/api": apiTarget };

export default defineConfig({
    root: fileURLToPath(new URL(".", import.meta.url)),
    plugins: [react(), tailwindcss()],
    server: { host: "127.0.0.1", port: 5173, proxy: apiProxy },
    preview: { host: "127.0.0.1", port: 4173, proxy: apiProxy },
});
