import tailwind from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { staticSecurityHeaders } from "./src/shared/security/security-headers.ts";

export default defineConfig({
  plugins: [
    tailwind(),
    tanstackStart(),
    nitro({
      plugins: ["./server/plugins/relay.ts"],
      routeRules: {
        "/assets/**": { headers: staticSecurityHeaders() },
      },
    }),
    viteReact(),
  ],
  resolve: { tsconfigPaths: true },
});
