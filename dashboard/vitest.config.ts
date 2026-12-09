import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "domain/**/*.test.ts",
      "application/**/*.test.ts",
      "infrastructure/**/*.test.ts",
      "lib/**/*.test.ts",
    ],
  },
});
