import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests execute handlers, not TanStack's generated HTTP transport.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});