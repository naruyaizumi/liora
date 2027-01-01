import { simulateExamplePing } from "./simulation.js";

function required<T extends Element>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Message simulator is missing ${selector}`);
    return element;
}

export function initializeMessageSimulator(root: HTMLElement): void {
    const form = required<HTMLFormElement>(root, "[data-simulation-form]");
    const input = required<HTMLInputElement>(root, "[data-simulation-input]");
    const steps = required<HTMLOListElement>(root, "[data-simulation-steps]");
    const results = required<HTMLElement>(root, "[data-simulation-results]");
    const response = required<HTMLElement>(root, "[data-simulation-response]");
    const responseLabel = required<HTMLElement>(root, "[data-simulation-response-label]");
    const status = required<HTMLElement>(root, "[data-simulation-status]");

    const run = () => {
        const simulation = simulateExamplePing(input.value);
        const items = simulation.steps.map((step, index) => {
            const item = document.createElement("li");
            item.dataset.status = step.status;
            const number = document.createElement("span");
            number.className = "simulation-step-number";
            number.textContent = String(index + 1).padStart(2, "0");
            const title = document.createElement("h3");
            title.textContent = step.title;
            const detail = document.createElement("p");
            detail.textContent = step.detail;
            const state = document.createElement("span");
            state.className = "simulation-step-state";
            state.textContent =
                step.status === "pass" ? "MATCH" : step.status === "fail" ? "STOP" : "SKIP";
            item.append(number, title, detail, state);
            return item;
        });
        steps.replaceChildren(...items);
        results.hidden = false;
        results.dataset.matched = String(simulation.matched);
        responseLabel.textContent = simulation.matched
            ? "Local literal response"
            : "No handler response";
        response.textContent = simulation.response ?? "Command path stopped before m.reply.";
        status.textContent = simulation.matched
            ? "Local demonstration matched. No socket, WhatsApp session, plugin import, or code execution occurred."
            : "Local demonstration did not match. No message was sent and no code was executed.";
    };

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        run();
    });
    input.addEventListener("input", () => {
        results.hidden = true;
        status.textContent = "Input changed. Run the local simulation again.";
    });
    root.querySelectorAll<HTMLButtonElement>("[data-simulation-example]").forEach((button) => {
        button.addEventListener("click", () => {
            input.value = button.dataset.simulationExample ?? "";
            run();
            input.focus();
        });
    });
    run();
}
