import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./tests/browser",
    testMatch: "**/*.browser.ts",
    fullyParallel: false,
    workers: 1,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [["list"]],
    use: {
        baseURL: "http://127.0.0.1:4321",
        headless: true,
        viewport: { width: 1440, height: 1000 },
        trace: "retain-on-failure",
        launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    },
    webServer: {
        command: "bun run preview --host 127.0.0.1 --port 4321",
        url: "http://127.0.0.1:4321",
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
    },
});
