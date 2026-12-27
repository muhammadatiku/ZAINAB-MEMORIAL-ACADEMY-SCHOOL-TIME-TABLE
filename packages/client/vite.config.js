import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const serverDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../server");
const serverEnvPath = path.join(serverDirectory, ".env");
const serverEnv = fs.existsSync(serverEnvPath) ? fs.readFileSync(serverEnvPath, "utf8") : "";
const portMatch = serverEnv.match(/^\s*PORT\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#\r\n]*))/m);
const apiPort = process.env.PORT || portMatch?.[1] || portMatch?.[2] || portMatch?.[3]?.trim() || "3000";

export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || "/",
  server: {
    proxy: {
      "/api": `http://127.0.0.1:${apiPort}`
    },
  },
  build: {
    outDir: "dist"
  }
});
