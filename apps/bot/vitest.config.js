import { defineConfig } from "vitest/config";
export default defineConfig({
    test: {
        include: ["tests/**/*.test.js"],
        setupFiles: ["tests/helpers/setup.js"],
        testTimeout: 30_000,
        hookTimeout: 30_000,
        server: {
            deps: {
                external: [/^bun:/],
            },
        },
        coverage: {
            provider: "v8",
            include: ["src/**/*.ts"],
            reporter: ["text-summary", "json-summary", "lcov"],
        },
    },
});
