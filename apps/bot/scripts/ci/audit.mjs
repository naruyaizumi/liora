import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { report, tally } from "./output.mjs";

const run = spawnSync("pnpm", ["audit", "--json"], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
});

let data;
try {
    data = JSON.parse(run.stdout);
} catch {
    console.error(run.stdout, run.stderr);
    process.exit(2);
}
if (data.error) {
    console.error(data.error.message || data.error);
    process.exit(2);
}

const advisories = Object.values(data.advisories || {});
const lines = advisories.map((a) => `${a.severity} ${a.module_name} ${a.vulnerable_versions}`);
const summary = tally(advisories, (a) => a.severity, ["critical", "high", "moderate", "low"]);

for (const line of lines) console.log(line);
report("Dependency audit", advisories.length, summary, lines);
const accepted = new Set(
    readFileSync("osv-scanner.toml", "utf8")
        .split("[[IgnoredVulns]]")
        .filter((block) => new Date(block.match(/effectiveUntil = (\S+)/)?.[1] || 0) > new Date())
        .map((block) => block.match(/id = "([^"]+)"/)?.[1])
);
const blocking = advisories.filter(
    (a) => ["high", "critical"].includes(a.severity) && !accepted.has(a.github_advisory_id)
);
for (const a of blocking) console.error(`Not accepted: ${a.github_advisory_id} ${a.module_name}`);
if (blocking.length) process.exit(1);
