import { readFileSync } from "node:fs";
import { report, tally } from "./output.mjs";

const read = (file) => JSON.parse(readFileSync(file, "utf8")).Results || [];
const RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };

const items = [...read("trivy-fs-results.json"), ...read("trivy-config-results.json")]
    .flatMap((result) => [
        ...(result.Vulnerabilities || []).map((v) => ({
            severity: v.Severity,
            text: `${v.VulnerabilityID} ${v.PkgName} ${v.InstalledVersion} -> ${v.FixedVersion || "belum ada fix"}`,
        })),
        ...(result.Misconfigurations || []).map((c) => ({
            severity: c.Severity,
            text: `${c.ID} ${result.Target}`,
        })),
    ])
    .sort((a, b) => (RANK[a.severity] ?? 3) - (RANK[b.severity] ?? 3));

report(
    "Trivy",
    items.length,
    tally(items, (i) => i.severity, ["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
    items.map((i) => `${i.severity.slice(0, 4)} ${i.text}`)
);
