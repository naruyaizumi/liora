import { expect, test } from "@playwright/test";

test("ranked search supports keyboard results, intents, filters, suggestions, and recent history", async ({
    page,
}) => {
    await page.goto("/search");
    await expect(page.locator("[data-search-index-meta]")).toContainText("indexed sections");
    const input = page.locator("[data-search-input]");
    await input.fill("env");
    await input.press("Enter");
    await expect(page.locator("[data-search-status]")).toContainText("ranked result");
    await expect(page.locator("[data-result-link]").first()).toHaveAttribute(
        "href",
        /\/docs\/installation/
    );
    await input.focus();
    await input.press("ArrowDown");
    await expect(page.locator("[data-result-link]").first()).toBeFocused();

    await input.fill("How do I configure the database?");
    await input.press("Enter");
    await expect(page.locator("[data-search-intent]")).toBeVisible();
    await expect(page.locator("[data-search-intent-title]")).toHaveText(
        "Database configuration and safety"
    );
    await expect(page.locator("[data-search-recent]")).toContainText("env");

    await page.getByLabel("Product", { exact: true }).check();
    await input.fill("plugin");
    await input.press("Enter");
    const categories = await page.locator(".search-result-meta .pixel-label").allTextContents();
    expect(categories.length).toBeGreaterThan(0);
    expect(categories.every((category) => category === "Product")).toBe(true);
    expect(page.url()).toContain("category=Product");

    await page.getByLabel("All", { exact: true }).check();
    await input.fill("inst");
    await expect(page.locator("[data-search-suggestions]")).toBeVisible();
    await input.press("ArrowDown");
    await expect(page.locator("[data-search-suggestions] [aria-selected='true']")).toBeVisible();
    await input.press("Escape");
    await expect(page.locator("[data-search-suggestions]")).toBeHidden();
});

test("playground renders, animates, exports, checks statically, and simulates locally", async ({
    page,
}) => {
    await page.goto("/playground");
    await expect(page.locator("[data-canvas-status]")).toContainText("palette colors");
    await expect(page.locator("[data-canvas-play]")).toBeEnabled();
    await page.locator("[data-canvas-palette]").selectOption("sunset");
    await page.locator("[data-canvas-dither]").selectOption("floyd-steinberg");
    await page.locator("[data-canvas-scale]").selectOption("2");
    await page.locator("[data-canvas-state]").selectOption("walk");
    await expect(page.locator("[data-canvas-frame]")).toBeEnabled();
    await page.locator("[data-canvas-play]").click();
    await expect(page.locator("[data-canvas-play]")).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(350);
    await page.locator("[data-canvas-play]").click();
    await expect(page.locator("[data-canvas-play]")).toHaveAttribute("aria-pressed", "false");
    const downloadEvent = page.waitForEvent("download");
    await page.locator("[data-canvas-export]").click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toBe("liora-sunset-floyd-steinberg-2x.png");

    await page.locator("[data-plugin-form] button[type='submit']").click();
    await expect(page.locator("[data-plugin-results]")).toBeVisible();
    await expect(page.locator("[data-plugin-summary]")).toContainText(
        "0 failures and 0 review warnings"
    );
    await page.locator("[data-plugin-source]").fill("const handler = async (m) => {};");
    await page.locator("[data-plugin-form] button[type='submit']").click();
    const pluginResults = page.locator("[data-plugin-results]");
    await expect(pluginResults).toBeVisible();
    await expect(pluginResults.locator('[data-status="fail"]').first()).toBeVisible();
    await expect(page.locator("[data-plugin-summary]")).toContainText(
        "Static contract checks found"
    );

    const simulationInput = page.locator("[data-simulation-input]");
    await simulationInput.fill(".example-ping");
    await page.locator("[data-simulation-form] button[type='submit']").click();
    await expect(page.locator("[data-simulation-response]")).toHaveText("PONG");
    await expect(page.locator("[data-simulation-results]")).toHaveAttribute("data-matched", "true");
    await simulationInput.fill("example-ping");
    await page.locator("[data-simulation-form] button[type='submit']").click();
    await expect(page.locator("[data-simulation-results]")).toHaveAttribute(
        "data-matched",
        "false"
    );
    await expect(page.locator("[data-simulation-response]")).toContainText("stopped");
});

test("theme and mascot controls persist and remain keyboard accessible", async ({ page }) => {
    await page.goto("/product");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.locator("[data-mascot-minimize]").click();
    await expect(page.locator("[data-mascot]")).toHaveAttribute("data-minimized", "true");
    await page.reload();
    await expect(page.locator("[data-mascot]")).toHaveAttribute("data-minimized", "true");
    await page.locator("[data-mascot-restore]").click();
    await expect(page.locator("[data-mascot]")).toHaveAttribute("data-minimized", "false");
    await page.locator("[data-mascot-activate]").focus();
    await page.locator("[data-mascot-activate]").press("Enter");
    await expect(page.locator("[data-mascot-hint]")).toBeVisible();
});

test("mascot clearance adapts without persisting the automatic mobile default", async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/search");
    await expect(page.locator("[data-mascot]")).toHaveAttribute("data-minimized", "false");
    const clearance = await page.evaluate(() => {
        const main = document.querySelector("main")?.getBoundingClientRect();
        const dock = document.querySelector("[data-mascot-dock]")?.getBoundingClientRect();
        return {
            mainRight: main?.right ?? 0,
            dockLeft: dock?.left ?? 0,
            padding: getComputedStyle(document.body).paddingRight,
        };
    });
    expect(clearance.padding).toBe("140px");
    expect(clearance.dockLeft).toBeGreaterThanOrEqual(clearance.mainRight - 1);

    await page.setViewportSize({ width: 320, height: 800 });
    await page.reload();
    await expect(page.locator("[data-mascot]")).toHaveAttribute("data-minimized", "true");
    await expect(page.locator("[data-mascot-restore]")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("liora-mascot-minimized"))).toBeNull();
    const restoreWidth = await page
        .locator("[data-mascot-restore]")
        .evaluate((element) => element.getBoundingClientRect().width);
    expect(restoreWidth).toBe(44);
});

test("compact repository pulse embeds little data and fetches only on explicit refresh", async ({
    page,
}) => {
    const activityRequests: string[] = [];
    page.on("request", (request) => {
        if (request.url().includes("/api/github/activity.json"))
            activityRequests.push(request.url());
    });
    await page.goto("/");
    await page.waitForTimeout(500);
    expect(activityRequests).toEqual([]);
    const initial = await page.locator(".github-pulse [data-github-initial]").textContent();
    const payload = JSON.parse(initial ?? "{}") as Record<string, unknown>;
    expect(payload.version).toBe(1);
    expect(payload).not.toHaveProperty("commits");
    expect(payload).not.toHaveProperty("contributors");
    expect(payload).not.toHaveProperty("workflowRuns");
    await page.locator(".github-pulse [data-github-refresh]").click();
    await expect(page.locator(".github-pulse [data-github-refresh-status]")).toContainText(
        "Updated from"
    );
    expect(activityRequests).toHaveLength(1);
    expect(activityRequests[0]).toContain("refresh=1");
});

test("WebGL scene selection works and unavailable WebGL retains the static fallback", async ({
    page,
}) => {
    await page.goto("/");
    await expect(page.locator("[data-pixel-world]")).toHaveAttribute("data-mode", "webgl", {
        timeout: 20_000,
    });
    await page.locator("[data-world-scene='plugin']").click();
    await expect(page.locator("[data-pixel-world]")).toHaveAttribute("data-scene", "plugin");
    await expect(page.locator("[data-world-scene='plugin']")).toHaveAttribute(
        "aria-pressed",
        "true"
    );

    await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (
            this: HTMLCanvasElement,
            type: string,
            ...args: unknown[]
        ) {
            if (type.includes("webgl")) return null;
            return original.call(this, type, ...args);
        } as typeof original;
    });
    await page.goto("/");
    await expect(page.locator("[data-pixel-world]")).toHaveAttribute("data-mode", "static");
    await expect(page.locator("[data-world-mode]")).toContainText("WebGL unavailable");
});

test("reduced motion keeps the static hero and pauses Canvas playback by default", async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForTimeout(500);
    await expect(page.locator("[data-pixel-world]")).toHaveAttribute("data-mode", "static");
    await expect(page.locator("[data-world-fallback]")).toBeVisible();
    await page.goto("/playground");
    await expect(page.locator("[data-canvas-play]")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("[data-canvas-status]")).toContainText("paused");
});
