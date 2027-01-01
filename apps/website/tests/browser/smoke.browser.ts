import { expect, test } from "@playwright/test";

const routes = [
    "/",
    "/product",
    "/activity",
    "/playground",
    "/search",
    "/docs",
    "/docs/installation",
    "/docs/plugins",
    "/docs/api",
    "/docs/troubleshooting",
    "/ecosystem",
    "/engineering",
    "/project",
    "/development",
    "/operations",
    "/governance",
];

test("public routes render without local request or runtime errors", async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    let route = "";
    page.on("pageerror", (error) => errors.push(`${route} pageerror: ${error.message}`));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(`${route} console: ${message.text()}`);
    });
    page.on("response", (response) => {
        if (response.url().startsWith("http://127.0.0.1:4321") && response.status() >= 400)
            errors.push(`${route} HTTP ${response.status()}: ${response.url()}`);
    });
    page.on("requestfailed", (request) => {
        if (request.failure()?.errorText === "net::ERR_ABORTED") return;
        if (request.url().startsWith("http://127.0.0.1:4321"))
            errors.push(
                `${route} request failed: ${request.url()} ${request.failure()?.errorText}`
            );
    });

    for (const path of routes) {
        route = path;
        const response = await page.goto(path, { waitUntil: "domcontentloaded" });
        expect(response?.status(), path).toBeLessThan(400);
        await expect(page.locator("h1").first(), path).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(200);
    }
    expect(errors).toEqual([]);
});

test("key routes have no horizontal overflow at mobile, tablet, and desktop widths", async ({
    page,
}) => {
    test.setTimeout(120_000);
    for (const width of [320, 768, 1440]) {
        await page.setViewportSize({ width, height: width === 320 ? 800 : 1000 });
        for (const path of ["/", "/search", "/playground", "/activity", "/docs/installation"]) {
            await page.goto(path, { waitUntil: "domcontentloaded" });
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(250);
            const overflow = await page.evaluate(() => {
                const viewport = document.documentElement.clientWidth;
                const offenders = [...document.querySelectorAll<HTMLElement>("body *")]
                    .filter((element) => {
                        const style = getComputedStyle(element);
                        if (
                            style.display === "none" ||
                            style.visibility === "hidden" ||
                            style.position === "fixed"
                        )
                            return false;
                        const rect = element.getBoundingClientRect();
                        return rect.width > 0 && (rect.right > viewport + 1 || rect.left < -1);
                    })
                    .slice(0, 12)
                    .map((element) => ({
                        tag: element.tagName,
                        class: element.className,
                        right: Math.round(element.getBoundingClientRect().right),
                        left: Math.round(element.getBoundingClientRect().left),
                    }));
                return { viewport, scrollWidth: document.documentElement.scrollWidth, offenders };
            });
            expect(
                overflow.scrollWidth,
                `${path} at ${width}px: ${JSON.stringify(overflow.offenders)}`
            ).toBe(width);
            if (
                (path === "/" && (width === 320 || width === 1440)) ||
                (path === "/playground" && width === 320) ||
                (path === "/search" && width === 1440)
            ) {
                await page.screenshot({
                    path: `test-results/screenshots/${path === "/" ? "home" : path.slice(1)}-${width}.png`,
                    fullPage: false,
                });
            }
        }
    }
});
