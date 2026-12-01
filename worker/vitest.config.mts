import { defineConfig } from "vitest/config";

// Plain Node tests: the worker's logic is a few fetch calls, injected or stubbed in each test
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
