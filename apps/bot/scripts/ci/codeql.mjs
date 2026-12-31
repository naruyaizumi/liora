import { execFileSync } from "node:child_process";
import { report } from "./output.mjs";

const { GITHUB_REPOSITORY: repo, GITHUB_REF: ref } = process.env;
const query = `repos/${repo}/code-scanning/alerts?state=open&tool_name=CodeQL&ref=${ref}&per_page=100`;
const pages = execFileSync("gh", ["api", "--paginate", "--slurp", query], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
});
const alerts = JSON.parse(pages).flat();
const lines = alerts.map((a) => {
    const { path, start_line: line } = a.most_recent_instance.location;
    return `${a.rule.id} ${path}:${line}`;
});

report("CodeQL", alerts.length, `${alerts.length} alert terbuka`, lines);
