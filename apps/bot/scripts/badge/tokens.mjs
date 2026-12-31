import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { encode } from "gpt-tokenizer/encoding/cl100k_base";

const total = execFileSync("git", ["ls-files", "-z", "apps/bot/src"], { encoding: "utf8" })
    .split("\0")
    .filter((file) => file.endsWith(".ts"))
    .reduce((sum, file) => sum + encode(readFileSync(file, "utf8")).length, 0);
const message = total >= 1000 ? `${(total / 1000).toFixed(1)}k` : String(total);

mkdirSync("badges-out", { recursive: true });
writeFileSync(
    "badges-out/tokens.json",
    JSON.stringify({ schemaVersion: 1, label: "tokens (cl100k)", message, color: "blue" })
);
console.log(`Tokens: ${message}`);
