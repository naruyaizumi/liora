import { spawnSync } from "node:child_process";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { report } from "./output.mjs";

process.chdir(join(dirname(fileURLToPath(import.meta.url)), "..", ".."));

const run = spawnSync(
    process.execPath,
    ["node_modules/eslint/bin/eslint.js", ".", "--format", "json"],
    {
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
    }
);
if (run.status > 1 || !run.stdout) {
    console.error(run.stderr);
    process.exit(2);
}

const files = JSON.parse(run.stdout);
const lines = files.flatMap((file) =>
    file.messages.map(
        (m) => `${relative(process.cwd(), file.filePath)}:${m.line} ${m.ruleId || "parse-error"}`
    )
);
const errors = files.reduce((sum, file) => sum + file.errorCount, 0);
const warnings = files.reduce((sum, file) => sum + file.warningCount, 0);

for (const line of lines) console.log(line);
report("ESLint", errors + warnings, `${errors} error, ${warnings} warning`, lines);
process.exit(run.status);
