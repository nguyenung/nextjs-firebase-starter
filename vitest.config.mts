import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/__tests__/**/*.test.ts"],
    // Emulator tests run separately with `pnpm test:emulator` (vitest.emulator.config.mts)
    exclude: [...configDefaults.exclude, "**/*.emulator.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
