import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { setOutput } from "../ci/output.mjs";

const { version } = JSON.parse(
    readFileSync(new URL("../../package.json", import.meta.url), "utf8")
);
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
    console.error(`Invalid version: ${version}`);
    process.exit(1);
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const tag = `v${version}`;
const tags = git("tag", "--list").split("\n");

if (process.argv.includes("--notes")) {
    const previous = git("tag", "--merged", "HEAD", "--sort=-creatordate")
        .split("\n")
        .find((name) => name && name !== tag);
    const range = previous ? `${previous}..HEAD` : "HEAD";
    const changes = git("log", range, "--pretty=format:- %s (%h)", "--no-merges");
    const base = `https://github.com/${process.env.GITHUB_REPOSITORY}`;
    const url = previous ? `${base}/compare/${previous}...${tag}` : `${base}/commits/${tag}`;
    writeFileSync(
        "release-notes.md",
        `# Release ${tag}\n\n## What's Changed\n\n${changes}\n\n## Full Changelog\n\n**Full Changelog**: ${url}\n`
    );
}

setOutput("version", version);
setOutput("release", String(!tags.includes(tag)));
setOutput("prerelease", String(version.includes("-")));
