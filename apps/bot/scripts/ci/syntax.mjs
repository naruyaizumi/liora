import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(join(dirname(fileURLToPath(import.meta.url)), "..", ".."));

const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === "node_modules" ? [] : walk(path);
        return /\.(js|mjs|cjs)$/.test(entry.name) ? [path] : [];
    });

const files = ["src", "scripts", "tests"].flatMap(walk);
const transpiler = new Bun.Transpiler({ loader: "js" });
const failed = files.filter((file) => {
    try {
        transpiler.transformSync(readFileSync(file, "utf8"));
        return false;
    } catch {
        return true;
    }
});
console.log(`${files.length - failed.length}/${files.length} files passed the syntax check`);
if (failed.length) process.exit(1);
