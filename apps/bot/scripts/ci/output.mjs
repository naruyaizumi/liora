import { appendFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

export function setOutput(name, value) {
    const file = process.env.GITHUB_OUTPUT;
    if (!file) return console.log(`${name}=${value}`);
    const marker = `ghadelimiter_${randomUUID()}`;
    appendFileSync(file, `${name}<<${marker}\n${value}\n${marker}\n`);
}

export function report(title, findings, headline, lines, limit = 5) {
    const detail = [headline, ...lines.slice(0, limit)].join("\n");
    setOutput("findings", findings);
    setOutput("detail", detail);

    const summary = process.env.GITHUB_STEP_SUMMARY;
    if (summary) appendFileSync(summary, `### ${title}\n\n\`\`\`text\n${detail}\n\`\`\`\n\n`);
}

export const tally = (items, severity, levels) =>
    levels
        .map(
            (level) => `${items.filter((i) => severity(i) === level).length} ${level.toLowerCase()}`
        )
        .join(", ");
