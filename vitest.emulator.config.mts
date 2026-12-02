import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration and Firestore rules tests. They need the emulators (`pnpm emulators`) and use their
// own project id, so clearing test data never touches the development data.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/__tests__/**/*.emulator.test.ts", "firebase/__tests__/**/*.emulator.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
    // Files share one emulator and clear it between tests
    fileParallelism: false,
    env: {
      FIREBASE_PROJECT_ID: "demo-firebase-starter-test",
      FIRESTORE_EMULATOR_HOST: "127.0.0.1:8082",
      FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
      // No GCP metadata server probe on the emulators (see .env.example)
      METADATA_SERVER_DETECTION: "none",
    },
  },
});
