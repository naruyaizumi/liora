/**
 * @file File manager command handler
 * @module plugins/owner/file
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import {
    readdir,
    mkdir,
    unlink,
    readFile,
    stat,
    chmod,
    rename,
    rm,
    writeFile,
} from "node:fs/promises";

import { join, resolve, extname, basename, dirname, relative, sep } from "node:path";

import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { builtinModules } from "node:module";
import type { PluginHandler } from "../../types/index.ts";
import type { MediaHit } from "#lib/converter";

class RunError extends Error {
    stdout: string;
    stderr: string;

    constructor(message: string, stdout: string, stderr: string) {
        super(message);
        this.stdout = stdout;
        this.stderr = stderr;
    }
}

const run = async (
    cmd: string,
    args: string[],
    opts: { cwd?: string; timeout?: number } = {}
): Promise<{ stdout: string; stderr: string }> => {
    const proc = Bun.spawn([cmd, ...args], {
        cwd: opts.cwd,
        stdout: "pipe",
        stderr: "pipe",
    });

    let killed = false;
    const timer = opts.timeout
        ? setTimeout(() => {
              killed = true;
              proc.kill("SIGKILL");
          }, opts.timeout)
        : undefined;

    const [stdout, stderr, code] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited,
    ]);
    if (timer) clearTimeout(timer);

    if (code !== 0 || killed) {
        throw new RunError(`Command failed with exit code ${killed ? 124 : code}`, stdout, stderr);
    }
    return { stdout, stderr };
};

const RICH = { TEXT: 2, TABLE: 4, CODE: 5 };
const HL = { DEFAULT: 0, KEYWORD: 1, METHOD: 2, STRING: 3, NUMBER: 4, COMMENT: 5 };

const BOT_JID = "867051314767696@bot";
const MAX_SAVE_BYTES = 100 * 1024 * 1024;
const BLOCK_LINES = 500;
const MAX_PARTS = 5;

interface LangInfo {
    name: string;
    type: string;
    mime: string;
    hash?: boolean;
    plain?: boolean;
}

interface HighlightPart {
    highlightType: number;
    codeContent: string;
}

interface CodePart {
    from: number;
    to: number;
    code: string;
}

const LANGS: Record<string, LangInfo> = {
    js: { name: "JavaScript", type: "Source code", mime: "application/javascript" },
    mjs: { name: "JavaScript", type: "Source code (ES module)", mime: "application/javascript" },
    cjs: { name: "JavaScript", type: "Source code (CommonJS)", mime: "application/javascript" },
    ts: { name: "TypeScript", type: "Source code", mime: "application/typescript" },
    json: { name: "JSON", type: "Data", mime: "application/json" },
    sh: { name: "Shell", type: "Shell script", mime: "text/x-shellscript", hash: true },
    py: { name: "Python", type: "Source code", mime: "text/x-python", hash: true },
    yml: { name: "YAML", type: "Configuration", mime: "text/yaml", hash: true },
    yaml: { name: "YAML", type: "Configuration", mime: "text/yaml", hash: true },
    toml: { name: "TOML", type: "Configuration", mime: "application/toml", hash: true },
    ini: { name: "INI", type: "Configuration", mime: "text/plain", hash: true },
    css: { name: "CSS", type: "Stylesheet", mime: "text/css" },
    html: { name: "HTML", type: "Markup", mime: "text/html", plain: true },
    xml: { name: "XML", type: "Markup", mime: "application/xml", plain: true },
    sql: { name: "SQL", type: "Query script", mime: "application/sql", plain: true },
    md: { name: "Markdown", type: "Document", mime: "text/markdown", plain: true },
    txt: { name: "Text", type: "Plain text", mime: "text/plain", plain: true },
    env: { name: "Env", type: "Environment config", mime: "text/plain", plain: true },
};

const BUILTIN = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));

const KEYWORDS = new Set([
    "const",
    "let",
    "var",
    "function",
    "return",
    "if",
    "else",
    "for",
    "while",
    "do",
    "switch",
    "case",
    "break",
    "continue",
    "new",
    "delete",
    "typeof",
    "instanceof",
    "in",
    "of",
    "class",
    "extends",
    "super",
    "this",
    "import",
    "export",
    "from",
    "default",
    "async",
    "await",
    "try",
    "catch",
    "finally",
    "throw",
    "yield",
    "static",
    "true",
    "false",
    "null",
    "undefined",
    "void",
]);

const STR = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/;
const NUM = /\b\d+(?:\.\d+)?\b/;
const IDENT = /[A-Za-z_$][\w$]*/;
const CMT_SLASH = /\/\/[^\n]*|\/\*[\s\S]*?\*\//;
const CMT_HASH = /#[^\n]*/;

const buildRe = (c: RegExp): RegExp =>
    new RegExp(`(${c.source})|(${STR.source})|(${NUM.source})|(${IDENT.source})`, "g");

const RE_SLASH = buildRe(CMT_SLASH);
const RE_HASH = buildRe(CMT_HASH);

const langOf = (file: string): LangInfo => {
    const ext = extname(file).slice(1).toLowerCase();
    return (
        LANGS[ext] || {
            name: ext ? ext.toUpperCase() : "Text",
            type: "Text",
            mime: "text/plain",
            plain: true,
        }
    );
};

const highlight = (code: string, lang: LangInfo): HighlightPart[] => {
    if (lang.plain) return [{ highlightType: HL.DEFAULT, codeContent: code }];

    const re = lang.hash ? RE_HASH : RE_SLASH;
    const out: HighlightPart[] = [];
    const push = (type: number, text: string): void => {
        if (!text) return;
        const last = out[out.length - 1];
        if (last && last.highlightType === type) last.codeContent += text;
        else out.push({ highlightType: type, codeContent: text });
    };

    let pos = 0;
    let m: RegExpExecArray | null;
    re.lastIndex = 0;

    while ((m = re.exec(code))) {
        push(HL.DEFAULT, code.slice(pos, m.index));

        let type = HL.DEFAULT;
        if (m[1] !== undefined) type = HL.COMMENT;
        else if (m[2] !== undefined) type = HL.STRING;
        else if (m[3] !== undefined) type = HL.NUMBER;
        else if (KEYWORDS.has(m[4])) type = HL.KEYWORD;
        else if (/^\s*\(/.test(code.slice(re.lastIndex, re.lastIndex + 16))) type = HL.METHOD;

        push(type, m[0]);
        pos = re.lastIndex;
    }

    push(HL.DEFAULT, code.slice(pos));
    return out;
};

const formatSize = (n: number): string =>
    n < 1024
        ? `${n} B`
        : n < 1048576
          ? `${(n / 1024).toFixed(1)} KB`
          : `${(n / 1048576).toFixed(2)} MB`;

const formatDate = (d: Date): string =>
    d.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });

const ago = (d: Date): string => {
    const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    if (s < 2592000) return `${Math.floor(s / 86400)}d ago`;
    return `${Math.floor(s / 2592000)}mo ago`;
};

const formatMode = (mode: number): string => {
    const bits = mode & 0o777;
    const sym = [...bits.toString(8).padStart(3, "0")]
        .map((d) => {
            const n = Number(d);
            return `${n & 4 ? "r" : "-"}${n & 2 ? "w" : "-"}${n & 1 ? "x" : "-"}`;
        })
        .join("");
    return `${sym} (${bits.toString(8)})`;
};

const count = (code: string, re: RegExp): number => (code.match(re) || []).length;

const listOf = (arr: string[], max = 5): string =>
    arr.length <= max
        ? arr.join(", ")
        : `${arr.slice(0, max).join(", ")} +${arr.length - max} more`;

const signature = (buf: Buffer): string => {
    const hex = [...buf.subarray(0, 8)]
        .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
        .join(" ");
    let note = "plain text";
    if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) note = "UTF-8 BOM";
    else if (buf[0] === 0x23 && buf[1] === 0x21) note = "shebang script";
    else if (buf[0] === 0x7b || buf[0] === 0x5b) note = "JSON-like";
    else if (buf[0] === 0x3c) note = "markup";
    return `${hex} (${note})`;
};

const indentStyle = (lines: string[]): string => {
    let tabs = 0;
    let spaces = 0;
    let prev = 0;
    const diffs = new Map<number, number>();

    for (const l of lines) {
        if (!l.trim()) continue;
        const lead = /^[ \t]*/.exec(l)![0];
        if (lead.startsWith("\t")) {
            tabs++;
        } else if (lead.length) {
            spaces++;
            const d = Math.abs(lead.length - prev);
            if ([2, 3, 4, 8].includes(d)) diffs.set(d, (diffs.get(d) || 0) + 1);
            prev = lead.length;
            continue;
        }
        prev = lead.startsWith("\t") ? prev : 0;
    }

    if (!tabs && !spaces) return "None";
    if (tabs && spaces && Math.min(tabs, spaces) / (tabs + spaces) > 0.05) {
        return `Mixed (${tabs} tab, ${spaces} space lines)`;
    }
    if (tabs > spaces) return "Tabs";
    const best = [...diffs.entries()].sort((a, b) => b[1] - a[1])[0];
    return best ? `${best[0]} spaces` : "Spaces";
};

const textStats = (lines: string[], lang: LangInfo, body: string): string[][] => {
    let longest = 0;
    let longestAt = 1;
    let sum = 0;
    let filled = 0;
    let trailing = 0;
    let comments = 0;
    const cm =
        lang.plain || lang.name === "JSON"
            ? null
            : lang.hash
              ? /^\s*#(?!!)/
              : /^\s*(?:\/\/|\/\*|\*)/;

    lines.forEach((l, i) => {
        if (l.length > longest) {
            longest = l.length;
            longestAt = i + 1;
        }
        if (l.trim()) {
            filled++;
            sum += l.length;
        }
        if (/[ \t]+$/.test(l)) trailing++;
        if (cm && cm.test(l)) comments++;
    });

    const rows: string[][] = [
        ["Longest line", `${longest} chars (line ${longestAt})`],
        ["Avg line length", `${filled ? Math.round(sum / filled) : 0} chars`],
    ];
    if (cm)
        rows.push([
            "Comment lines",
            `${comments} (${Math.round((comments / Math.max(1, lines.length)) * 100)}%)`,
        ]);
    rows.push(["Indentation", indentStyle(lines)]);
    rows.push([
        "Trailing whitespace",
        trailing ? `${trailing} line${trailing > 1 ? "s" : ""}` : "None",
    ]);
    rows.push(["Final newline", body.endsWith("\n") ? "Yes" : "No"]);
    const nonAscii = count(body, /[\u0080-\uFFFF]/g);
    if (nonAscii) rows.push(["Non-ASCII chars", String(nonAscii)]);
    return rows;
};

const importSources = (
    code: string
): {
    builtin: string[];
    external: string[];
    local: string[];
} => {
    const re =
        /\bfrom\s+["']([^"']+)["']|\brequire\(\s*["']([^"']+)["']\s*\)|\bimport\(\s*["']([^"']+)["']\s*\)|^\s*import\s+["']([^"']+)["']/gm;
    const builtin = new Set<string>();
    const external = new Set<string>();
    const local = new Set<string>();
    let m: RegExpExecArray | null;

    while ((m = re.exec(code))) {
        const spec = m[1] || m[2] || m[3] || m[4];
        if (!spec) continue;
        if (/^[./]/.test(spec)) local.add(spec);
        else if (spec.startsWith("node:") || BUILTIN.has(spec)) builtin.add(spec);
        else
            external.add(
                spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]
            );
    }

    return { builtin: [...builtin], external: [...external], local: [...local] };
};

const jsInsights = (code: string): string[][] => {
    const rows: string[][] = [];
    const esm = /^\s*(?:import|export)\s/m.test(code);
    const cjs = /\brequire\(|module\.exports|\bexports\./.test(code);
    rows.push([
        "Module system",
        esm && cjs ? "Mixed (ESM + CommonJS)" : esm ? "ES Module" : cjs ? "CommonJS" : "Script",
    ]);

    const src = importSources(code);
    const total = src.builtin.length + src.external.length + src.local.length;
    rows.push([
        "Imports",
        String(count(code, /^\s*import\s[^;]*?from\s|^\s*import\s+["']|\brequire\(/gm)),
    ]);
    if (total) {
        rows.push([
            "Import sources",
            `${src.builtin.length} built-in, ${src.external.length} external, ${src.local.length} local`,
        ]);
        if (src.external.length) rows.push(["External packages", listOf(src.external)]);
        if (src.builtin.length) rows.push(["Built-in modules", listOf(src.builtin)]);
        if (src.local.length) rows.push(["Local imports", listOf(src.local)]);
    }

    const named = count(code, /^\s*export\s/gm) + (/module\.exports\s*=/.test(code) ? 1 : 0);
    rows.push(["Exports", String(named)]);
    const def = /^\s*export\s+default\s+(?:async\s+)?(?:function\s*\*?\s*|class\s+)?(\w+)?/m.exec(
        code
    );
    rows.push([
        "Default export",
        def
            ? `Yes (${def[1] || "anonymous"})`
            : /module\.exports\s*=/.test(code)
              ? "module.exports"
              : "No",
    ]);
    rows.push(["Classes", String(count(code, /^\s*(?:export\s+)?(?:default\s+)?class\s+\w+/gm))]);
    rows.push(["Functions", `~${count(code, /\bfunction\b|=>/g)}`]);
    rows.push(["Async functions", String(count(code, /\basync\b/g))]);
    const todo = count(code, /\b(?:TODO|FIXME|HACK|XXX)\b/g);
    if (todo) rows.push(["TODO / FIXME", String(todo)]);
    return rows;
};

const depthOf = (v: unknown): number =>
    v && typeof v === "object" ? 1 + Math.max(0, ...Object.values(v).map(depthOf)) : 0;

const insights = (code: string, ext: string): string[][] => {
    const rows: string[][] = [];

    if (["js", "mjs", "cjs", "ts"].includes(ext)) return jsInsights(code);

    if (ext === "json") {
        try {
            const j = JSON.parse(code);
            rows.push(["Valid JSON", "Yes"]);
            rows.push(["Max depth", String(depthOf(j))]);
            if (Array.isArray(j)) {
                rows.push(["Items", String(j.length)]);
            } else if (j && typeof j === "object") {
                rows.push(["Top-level keys", String(Object.keys(j).length)]);
                if (j.name && j.version) rows.push(["Package", `${j.name}@${j.version}`]);
                if (j.type) rows.push(["Module type", String(j.type)]);
                if (j.main) rows.push(["Main", String(j.main)]);
                if (j.license) rows.push(["License", String(j.license)]);
                if (j.engines?.node) rows.push(["Node engine", String(j.engines.node)]);
                if (j.scripts)
                    rows.push([
                        "Scripts",
                        `${Object.keys(j.scripts).length}: ${listOf(Object.keys(j.scripts), 4)}`,
                    ]);
                const dep = Object.keys(j.dependencies || {});
                const dev = Object.keys(j.devDependencies || {});
                if (dep.length || dev.length) {
                    rows.push(["Dependencies", `${dep.length} prod, ${dev.length} dev`]);
                    if (dep.length) rows.push(["Prod packages", listOf(dep)]);
                }
            }
        } catch (e) {
            rows.push(["Valid JSON", `No: ${(e as Error).message.slice(0, 60)}`]);
        }
        return rows;
    }

    if (ext === "md") {
        rows.push(["Headings", String(count(code, /^#{1,6}\s/gm))]);
        rows.push(["Links", String(count(code, /\[[^\]]+\]\([^)]+\)/g))]);
        rows.push(["Code blocks", String(Math.floor(count(code, /^\s*```/gm) / 2))]);
        return rows;
    }

    if (ext === "sh") {
        if (code.startsWith("#!")) rows.push(["Shebang", code.split("\n")[0].slice(0, 60)]);
        rows.push([
            "Functions",
            String(count(code, /^\s*(?:function\s+\w+|\w+\s*\(\s*\)\s*\{)/gm)),
        ]);
        return rows;
    }

    if (ext === "py") {
        rows.push(["Imports", String(count(code, /^\s*(?:import|from)\s/gm))]);
        rows.push(["Functions", String(count(code, /^\s*(?:async\s+)?def\s/gm))]);
        rows.push(["Classes", String(count(code, /^\s*class\s/gm))]);
        return rows;
    }

    if (ext === "yml" || ext === "yaml") {
        rows.push(["Top-level keys", String(count(code, /^[A-Za-z_][\w-]*:/gm))]);
        return rows;
    }

    if (ext === "env") {
        rows.push(["Variables", String(count(code, /^\s*[A-Za-z_]\w*=/gm))]);
        return rows;
    }

    return rows;
};

const gitInfo = async (fp: string): Promise<string[][]> => {
    const opts = { cwd: dirname(fp), timeout: 3000 };
    try {
        const [log, st] = await Promise.all([
            run("git", ["log", "-1", "--format=%h%x09%s%x09%ct", "--", fp], opts),
            run("git", ["status", "--porcelain", "--", fp], opts),
        ]);
        const rows: string[][] = [];
        const [hash, subject = "", ct] = log.stdout.trim().split("\t");
        if (hash) {
            const msg = subject.length > 50 ? `${subject.slice(0, 50)}…` : subject;
            rows.push(["Last commit", `${hash} · ${msg} (${ago(new Date(Number(ct) * 1000))})`]);
        }
        const flag = st.stdout.slice(0, 2);
        let status = hash ? "Clean" : "Ignored";
        if (flag.includes("?")) status = "Untracked";
        else if (flag.includes("M")) status = "Modified";
        else if (flag.includes("A")) status = "Added";
        else if (flag.includes("D")) status = "Deleted";
        rows.push(["Git status", status]);
        return rows;
    } catch {
        return [];
    }
};

const splitParts = (lines: string[], startLine: number): CodePart[] => {
    const parts: CodePart[] = [];
    let buf: string[] = [];
    let from = startLine;

    lines.forEach((line, i) => {
        buf.push(line);

        if (buf.length >= BLOCK_LINES) {
            parts.push({
                from,
                to: startLine + i,
                code: buf.join("\n"),
            });

            buf = [];
            from = startLine + i + 1;
        }
    });

    if (buf.length) {
        parts.push({
            from,
            to: startLine + lines.length - 1,
            code: buf.join("\n"),
        });
    }

    return parts;
};

const parseTarget = (
    segs: string[]
): { segs: string[]; range: { from: number; to: number } | null } => {
    const last = segs[segs.length - 1];
    const mt = /^(.+?):(\d+)(?:-(\d+))?$/.exec(last);
    if (!mt) return { segs, range: null };
    return {
        segs: [...segs.slice(0, -1), mt[1]],
        range: { from: Number(mt[2]), to: mt[3] ? Number(mt[3]) : Number(mt[2]) },
    };
};

const CONTEXT = {
    forwardingScore: 1,
    isForwarded: true,
    forwardedAiBotMessageInfo: { botJid: BOT_JID },
    forwardOrigin: 4,
};

const GIT_ICONS: Record<string, string> = { "Last commit": "🔖", "Git status": "📌" };

const gitFooter = (git: string[][]): string =>
    git.length
        ? ["━".repeat(18), ...git.map(([k, v]) => `${GIT_ICONS[k] || "•"} *${k}*: ${v}`)].join("\n")
        : "";

type SubMessage =
    | { messageType: number; messageText: string }
    | {
          messageType: number;
          tableMetadata: { title: string; rows: { items: string[]; isHeading?: boolean }[] };
      }
    | {
          messageType: number;
          codeMetadata: { codeLanguage: string; codeBlocks: HighlightPart[] };
      };

interface RichInput {
    name: string;
    rows: string[][];
    parts: CodePart[];
    lang: LangInfo;
    total: number;
    shown: number;
    summary: string;
    footer: string;
}

const buildRich = ({ name, rows, parts, lang, total, shown, summary, footer }: RichInput) => {
    const subs: SubMessage[] = [
        { messageType: RICH.TEXT, messageText: `📄 *${name}*\n${summary}` },
        {
            messageType: RICH.TABLE,
            tableMetadata: {
                title: "Details",
                rows: [
                    { items: ["Field", "Value"], isHeading: true },
                    ...rows.map(([k, v]) => ({ items: [k, v] })),
                ],
            },
        },
    ];

    parts.forEach((p, i) => {
        if (parts.length > 1 || shown !== total) {
            subs.push({
                messageType: RICH.TEXT,
                messageText: `*Part ${i + 1}/${parts.length}* · lines ${p.from}-${p.to} of ${total}`,
            });
        }
        subs.push({
            messageType: RICH.CODE,
            codeMetadata: {
                codeLanguage: lang.name.toLowerCase(),
                codeBlocks: highlight(p.code, lang),
            },
        });
    });

    if (footer) subs.push({ messageType: RICH.TEXT, messageText: footer });

    const richResponseMessage = {
        messageType: 1,
        submessages: subs,
        contextInfo: CONTEXT,
    };

    return { botForwardedMessage: { message: { richResponseMessage } } };
};

const trimError = (text: string): string =>
    text
        .split("\n")
        .filter((line) => line.trim() && !line.includes("node:internal"))
        .slice(0, 8)
        .join("\n");

const checkJavaScript = async (fp: string): Promise<string | null> => {
    const ext = extname(fp).toLowerCase();
    const loader = ext === ".ts" || ext === ".mts" || ext === ".cts" ? "ts" : "js";
    try {
        const source = await readFile(fp, "utf8");
        new Bun.Transpiler({ loader }).transformSync(source);
    } catch (e) {
        const err = e as { message?: string };
        return trimError(err.message || "Syntax check failed");
    }

    const pluginDir = fileURLToPath(new URL("..", import.meta.url));
    if (!fp.startsWith(pluginDir + sep)) return null;

    try {
        await run(
            process.execPath,
            ["-e", `await import(${JSON.stringify(pathToFileURL(fp).href)})`],
            { cwd: process.cwd(), timeout: 15_000 }
        );
        return null;
    } catch (e) {
        const err = e as { stderr?: string; message?: string };
        return trimError(err.stderr || err.message || "Plugin import failed");
    }
};

const saveChecked = async (
    fp: string,
    write: (tmp: string) => Promise<unknown>
): Promise<{ reloaded: boolean }> => {
    const backup = await readFile(fp).catch(() => null);
    const mode = await stat(fp).then(
        (s) => s.mode & 0o777,
        () => 0o644
    );
    const tmp = `${fp}.${Date.now()}.tmp`;

    await mkdir(dirname(fp), { recursive: true });
    try {
        await write(tmp);
        await chmod(tmp, mode);
        await rename(tmp, fp);
    } finally {
        await rm(tmp, { force: true });
    }

    const rollback = async (): Promise<void> => {
        if (backup) await writeFile(fp, backup);
        else await rm(fp, { force: true });
    };

    const ext = extname(fp).toLowerCase();
    if (ext !== ".ts" && ext !== ".js" && ext !== ".mts" && ext !== ".cts") {
        return { reloaded: false };
    }

    const problem = await checkJavaScript(fp);
    if (problem) {
        await rollback();
        throw new Error(`Invalid JavaScript/TypeScript, save rolled back:\n${problem}`);
    }

    if (ext !== ".ts") return { reloaded: false };

    const pluginDir = fileURLToPath(new URL("..", import.meta.url));
    const reloadSingle = global.reloadSinglePlugin;
    if (!fp.startsWith(pluginDir + sep) || !reloadSingle) {
        return { reloaded: false };
    }

    if (!(await reloadSingle(fp))) {
        await rollback();
        if (backup) await reloadSingle(fp);
        throw new Error(
            "Plugin reload failed, save rolled back. Check the bot log for the import error."
        );
    }

    return { reloaded: true };
};

const handler: PluginHandler = async (m, { sock, args, usedPrefix, command }) => {
    if (!args.length) {
        await m.reply(`*File Manager*

*Usage:*
│ • ${usedPrefix + command} s <path> - Save file (reply to media/doc, or reply to code with the full file path)
│ • ${usedPrefix + command} d <path> - Delete file
│ • ${usedPrefix + command} g <path>[:from-to] - Get file (preview)
│ • ${usedPrefix + command} gd <path> - Get file (document)
│ • ${usedPrefix + command} r - Reload plugins

*Examples:*
│ • ${usedPrefix + command} s src lib\n│ • ${usedPrefix + command} s src plugins tool tool-vo (reply to code, .ts added)
│ • ${usedPrefix + command} d src lib core.ts
│ • ${usedPrefix + command} g src plugins info info-ping.ts
│ • ${usedPrefix + command} g src main.ts:10-60`);
        return;
    }

    const mode = args[0].toLowerCase();

    try {
        switch (mode) {
            case "s": {
                const pth = args.slice(1);

                let t = pth.length ? join(process.cwd(), ...pth) : process.cwd();

                t = resolve(t);

                if (!m.quoted) {
                    const items = await readdir(t, {
                        withFileTypes: true,
                    }).catch(() => null);

                    if (!items) {
                        await m.reply(`Folder not found: ${t}`);
                        return;
                    }

                    const list =
                        items
                            .sort((a, b) =>
                                a.isDirectory() === b.isDirectory()
                                    ? a.name.localeCompare(b.name)
                                    : a.isDirectory()
                                      ? -1
                                      : 1
                            )
                            .map(
                                (i) =>
                                    `${i.isDirectory() ? "📁" : "📄"} ${i.name}${i.isDirectory() ? "/" : ""}`
                            )
                            .join("\n") || "(empty)";

                    await m.reply(`Path: ${t}

${list}`);
                    return;
                }

                const q = m.quoted;
                const media = q.media as MediaHit | null;

                if (!media) {
                    const code = q.text || "";
                    if (!code.trim()) {
                        await m.reply("Need media, document, or code to save");
                        return;
                    }
                    if (!pth.length) {
                        await m.reply(
                            `Reply to code with the full file path\nEx: ${usedPrefix + command} s src plugins tool tool-vo`
                        );
                        return;
                    }
                    if (!extname(t)) t += ".ts";

                    const { reloaded } = await saveChecked(t, (tmp) =>
                        writeFile(tmp, code.endsWith("\n") ? code : `${code}\n`)
                    );

                    await m.reply(
                        `Saved: ${relative(process.cwd(), t)}${reloaded ? "\nPlugin reloaded" : ""}`
                    );
                    return;
                }

                const { mimetype = "", fileName } = media.content as {
                    mimetype?: string;
                    fileName?: string;
                };
                const ext = mimetype.split("/")[1]?.split(";")[0] || "bin";
                const name = fileName ? basename(fileName) : `file-${Date.now()}.${ext}`;
                const fp = resolve(t, name);

                const { reloaded } = await saveChecked(fp, (tmp) => q.saveTo(tmp, MAX_SAVE_BYTES));

                await m.reply(
                    `Saved: ${relative(process.cwd(), fp)}${reloaded ? "\nPlugin reloaded" : ""}`
                );
                return;
            }

            case "d": {
                if (args.length < 2) {
                    await m.reply(`Need file path
Ex: ${usedPrefix + command} d plugins owner file`);
                    return;
                }

                let t = join(...args.slice(1));

                if (!extname(t)) t += ".ts";

                const fp = resolve(process.cwd(), t);

                await unlink(fp);

                await m.reply("File deleted");
                return;
            }

            case "g":
            case "gd": {
                if (args.length < 2) {
                    await m.reply(`Need file path
Ex: ${usedPrefix + command} ${mode} plugins owner file`);
                    return;
                }

                const { segs, range } =
                    mode === "g"
                        ? parseTarget(args.slice(1))
                        : { segs: args.slice(1), range: null };

                let t = join(...segs);

                if (!extname(t)) t += ".ts";

                const fp = resolve(process.cwd(), t);
                const rel = relative(process.cwd(), fp).split(sep).join("/");
                const name = basename(t);
                const lang = langOf(name);
                const [buf, info] = await Promise.all([readFile(fp), stat(fp)]);

                const sendDocument = () =>
                    sock.sendMessage(
                        m.chat,
                        {
                            document: buf,
                            fileName: name,
                            mimetype: lang.mime,
                        },
                        { quoted: m }
                    );

                const text = buf.toString("utf8");
                const previewable = mode === "g" && !buf.includes(0) && !text.includes("\uFFFD");
                if (!previewable) {
                    await sendDocument();
                    break;
                }

                const bom = text.charCodeAt(0) === 0xfeff;
                const body = bom ? text.slice(1) : text;
                const eol = body.includes("\r\n") ? "CRLF" : "LF";
                const allLines = body.replace(/\r\n/g, "\n").split("\n");
                if (allLines.length > 1 && allLines[allLines.length - 1] === "") allLines.pop();
                const total = allLines.length;

                let from = 1;
                let to = total;

                if (range) {
                    from = Math.max(1, range.from);
                    to = Math.min(total, Math.max(from, range.to));
                    if (from > total) {
                        await m.reply(`Range out of bounds. ${rel} has ${total} lines.`);
                        return;
                    }
                }

                const shownLines = allLines.slice(from - 1, to);
                const parts = splitParts(shownLines, from);

                if (parts.length > MAX_PARTS) {
                    await m.reply(
                        `Too large for a preview (${formatSize(buf.length)}, ${total} lines). Sent as a document.\nTip: ${usedPrefix + command} g ${rel}:1-150`
                    );
                    await sendDocument();
                    break;
                }

                const ext = extname(name).slice(1).toLowerCase();
                const sha = createHash("sha256").update(buf).digest("hex");
                const blank = allLines.filter((l) => !l.trim()).length;

                const git = await gitInfo(fp);

                const sha512 = createHash("sha512").update(buf).digest("hex");

                const rows: string[][] = [
                    ["Path", rel],
                    ["Language", lang.name],
                    ["Size", `${formatSize(buf.length)} (${body.length} chars)`],
                    ["Lines", `${total} (${blank} blank)`],
                    ["Encoding", `UTF-8${bom ? " with BOM" : ""}, ${eol}`],
                    ["File type", lang.type || "Text"],
                    ["MIME type", lang.mime],
                    ["Words", String(count(body, /\S+/g))],
                    ["Modified", `${formatDate(info.mtime)} (${ago(info.mtime)})`],
                    ["Permissions", formatMode(info.mode)],
                    ["SHA-256", `${sha.slice(0, 16)}…`],
                    ["SHA-512", `${sha512.slice(0, 24)}…`],
                    ["File signature", signature(buf)],
                    ...textStats(allLines, lang, body),
                    ...insights(body, ext),
                ];

                if (range) rows.push(["Showing", `lines ${from}-${to} of ${total}`]);

                const summary = `edited ${ago(info.mtime)}`;

                try {
                    await sock.relayMessage(
                        m.chat,
                        buildRich({
                            name,
                            rows,
                            parts,
                            lang,
                            total,
                            shown: shownLines.length,
                            summary,
                            footer: gitFooter(git),
                        }),
                        {}
                    );
                } catch (e) {
                    console.error("[file] rich preview failed:", e);
                    await sendDocument();
                    break;
                }

                break;
            }

            case "r": {
                await global.reloadAllPlugins!();
                await global.reloadHandler!();

                await m.reply("Reloaded");
                return;
            }

            default: {
                await m.reply(`*File Manager*

*Usage:*
│ • ${usedPrefix + command} s <path>
│ • ${usedPrefix + command} d <path>
│ • ${usedPrefix + command} g <path>[:from-to]
│ • ${usedPrefix + command} gd <path>
│ • ${usedPrefix + command} r`);
                return;
            }
        }
    } catch (e) {
        await m.reply(`Error: ${(e as Error).message}`);
        return;
    }
};

handler.help = ["file"];
handler.tags = ["owner"];
handler.command = /^(file|f)$/i;
handler.owner = true;

export default handler;
