import { validatePluginSource } from "./plugin-check.js";

function required<T extends Element>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Plugin contract lab is missing ${selector}`);
    return element;
}

export function initializePluginContractLab(root: HTMLElement): void {
    const form = required<HTMLFormElement>(root, "[data-plugin-form]");
    const source = required<HTMLTextAreaElement>(root, "[data-plugin-source]");
    const results = required<HTMLElement>(root, "[data-plugin-results]");
    const list = required<HTMLUListElement>(root, "[data-plugin-checks]");
    const summary = required<HTMLElement>(root, "[data-plugin-summary]");
    const status = required<HTMLElement>(root, "[data-plugin-status]");
    const copy = required<HTMLButtonElement>(root, "[data-plugin-copy]");

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const result = validatePluginSource(source.value);
        const failures = result.checks.filter((check) => check.status === "fail").length;
        const warnings = result.checks.filter((check) => check.status === "warn").length;
        summary.textContent = result.valid
            ? `Static contract checks completed: ${failures} failures and ${warnings} review ${warnings === 1 ? "warning" : "warnings"}. No code was executed.`
            : `Static contract checks found ${failures} ${failures === 1 ? "failure" : "failures"} and ${warnings} review ${warnings === 1 ? "warning" : "warnings"}. No code was executed.`;
        const items = result.checks.map((check) => {
            const item = document.createElement("li");
            item.dataset.status = check.status;
            const badge = document.createElement("span");
            badge.className = "plugin-check-status";
            badge.textContent =
                check.status === "pass" ? "PASS" : check.status === "warn" ? "REVIEW" : "FAIL";
            const title = document.createElement("h3");
            title.textContent = check.label;
            const detail = document.createElement("p");
            detail.textContent = check.detail;
            item.append(badge, title, detail);
            return item;
        });
        list.replaceChildren(...items);
        results.hidden = false;
        status.textContent =
            "Static analysis finished. Submitted source was not imported, evaluated, transpiled, or sent over the network.";
    });

    source.addEventListener("input", () => {
        results.hidden = true;
        status.textContent =
            "Source changed. Run the static checks again to replace the previous result.";
    });

    copy.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(source.value);
            status.textContent = "Plugin source copied locally to the clipboard.";
        } catch {
            source.focus();
            source.select();
            status.textContent =
                "Clipboard access was unavailable. The source is selected for manual copying.";
        }
    });
}
