import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const coverageDir = join(root, "coverage");
const source = readFileSync(join(coverageDir, "lcov.info"), "utf8");
const records = new Map();
let current;

for (const line of source.split(/\r?\n/)) {
    if (line.startsWith("SF:")) {
        current = {
            path: line.slice(3),
            lineTotal: null,
            lineCovered: null,
            functionTotal: null,
            functionCovered: null,
            branchTotal: null,
            branchCovered: null,
            statements: new Map(),
            branches: [],
        };
        records.set(current.path, current);
    } else if (!current) {
        continue;
    } else if (line.startsWith("DA:")) {
        const [lineNumber, hits] = line.slice(3).split(",");
        current.statements.set(Number(lineNumber), Number(hits));
    } else if (line.startsWith("LF:")) {
        current.lineTotal = Number(line.slice(3));
    } else if (line.startsWith("LH:")) {
        current.lineCovered = Number(line.slice(3));
    } else if (line.startsWith("FNF:")) {
        current.functionTotal = Number(line.slice(4));
    } else if (line.startsWith("FNH:")) {
        current.functionCovered = Number(line.slice(4));
    } else if (line.startsWith("BRF:")) {
        current.branchTotal = Number(line.slice(4));
    } else if (line.startsWith("BRH:")) {
        current.branchCovered = Number(line.slice(4));
    } else if (line.startsWith("BRDA:")) {
        const taken = line.split(",")[3];
        current.branches.push(taken === "-" ? 0 : Number(taken));
    } else if (line === "end_of_record") {
        current = null;
    }
}

if (!records.size) throw new Error("No LCOV records found");

const metric = (total, covered) => ({
    total,
    covered,
    skipped: 0,
    pct: total === 0 ? null : Number(((covered / total) * 100).toFixed(2)),
});

const summarize = (record) => {
    const statements = [...record.statements.values()];
    const statementCovered = statements.filter((hits) => hits > 0).length;
    const branchCovered = record.branches.filter((hits) => hits > 0).length;
    return {
        lines: metric(
            record.lineTotal ?? statements.length,
            record.lineCovered ?? statementCovered
        ),
        statements: metric(statements.length, statementCovered),
        functions: metric(record.functionTotal ?? 0, record.functionCovered ?? 0),
        branches: metric(
            record.branchTotal ?? record.branches.length,
            record.branchCovered ?? branchCovered
        ),
    };
};

const keys = ["lines", "statements", "functions", "branches"];
const totals = Object.fromEntries(keys.map((key) => [key, { total: 0, covered: 0 }]));
const output = {};

for (const [path, record] of records) {
    const summary = summarize(record);
    output[path] = summary;
    for (const key of keys) {
        totals[key].total += summary[key].total;
        totals[key].covered += summary[key].covered;
    }
}

output.total = Object.fromEntries(
    keys.map((key) => [key, metric(totals[key].total, totals[key].covered)])
);
writeFileSync(join(coverageDir, "coverage-summary.json"), `${JSON.stringify(output, null, 2)}\n`);
