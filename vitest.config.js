import { defineConfig } from "vitest/config";
export default defineConfig({
    test: {
        include: ["tests/**/*.test.js"],
        setupFiles: ["tests/helpers/setup.js"],
        testTimeout: 30_000,
        hookTimeout: 30_000,
        coverage: {
            provider: "v8",
            include: ["src/**/*.js"],
            reporter: ["text-summary", "json-summary", "lcov"],
        },
    },
});
