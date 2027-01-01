export type PluginCheckStatus = "pass" | "warn" | "fail";

export interface PluginCheck {
    id: string;
    label: string;
    status: PluginCheckStatus;
    detail: string;
}

export interface PluginCheckResult {
    valid: boolean;
    checks: PluginCheck[];
    commands: string[];
    staticResponse: string | null;
}

export const maximumPluginSourceLength = 20_000;

function stringValues(value: string): string[] {
    return [...value.matchAll(/["']([^"'\n\r]+)["']/g)].map((match) => match[1]).filter(Boolean);
}

// Keep literals intact for metadata and reply extraction. Slash context is
// limited to the expressions this pattern checker recognizes.
function withoutComments(source: string): string {
    const tokens = /\s+|[A-Za-z_$][\w$]*|\d+|./sy;
    const regexp = /\/(?:\\.|\[(?:\\.|[^\\\]\r\n])*\]|[^/\\[\r\n])+\/[a-z]*/y;
    let result = "";
    let expressionStart = true;
    let index = 0;
    while (index < source.length) {
        const char = source[index];
        const next = source[index + 1];
        if (char === "/" && (next === "/" || next === "*")) {
            const start = index;
            index += 2;
            if (next === "/") {
                while (index < source.length && !/[\r\n\u2028\u2029]/.test(source[index])) index++;
            } else {
                const end = source.indexOf("*/", index);
                index = end < 0 ? source.length : end + 2;
            }
            result += source.slice(start, index).replace(/[^\r\n\u2028\u2029]/g, " ");
            continue;
        }
        if (char === '"' || char === "'" || char === "\x60") {
            const start = index++;
            while (index < source.length) {
                const current = source[index++];
                if (current === char) break;
                if (current === "\\") index++;
            }
            result += source.slice(start, index);
            expressionStart = false;
            continue;
        }
        if (char === "/" && expressionStart) {
            regexp.lastIndex = index;
            const literal = regexp.exec(source);
            if (literal) {
                result += literal[0];
                index = regexp.lastIndex;
                expressionStart = false;
                continue;
            }
        }
        tokens.lastIndex = index;
        const token = tokens.exec(source)![0];
        index = tokens.lastIndex;
        result += token;
        if (!/^\s/.test(token)) {
            expressionStart =
                /^[({[=,:;!?&|+*%~^<>/-]$/.test(token) ||
                /^(?:return|throw|case|yield|await|typeof|void|delete|in|of)$/.test(token);
        }
    }
    return result;
}

export function validatePluginSource(source: string): PluginCheckResult {
    const checks: PluginCheck[] = [];
    const add = (id: string, label: string, status: PluginCheckStatus, detail: string) =>
        checks.push({ id, label, status, detail });
    const oversized = source.length > maximumPluginSourceLength;
    add(
        "size",
        "Bounded source input",
        oversized ? "fail" : "pass",
        oversized
            ? `Source exceeds ${maximumPluginSourceLength.toLocaleString()} characters.`
            : `${source.length.toLocaleString()} of ${maximumPluginSourceLength.toLocaleString()} characters.`
    );
    if (oversized) return { valid: false, checks, commands: [], staticResponse: null };

    source = withoutComments(source);
    const handler =
        /(?:\b(?:const|let|var)\s+handler\s*=\s*async\s*\(|\basync\s+function\s+handler\s*\()/.test(
            source
        );
    add(
        "handler",
        "Async handler declaration",
        handler ? "pass" : "fail",
        handler
            ? "A static async handler declaration was found."
            : "Declare an async handler before exporting it."
    );
    const defaultExport = /\bexport\s+default\s+handler\s*;?/.test(source);
    add(
        "export",
        "Default handler export",
        defaultExport ? "pass" : "fail",
        defaultExport
            ? "The loader-facing default export is present."
            : "Add `export default handler;` after the contract metadata."
    );

    const helpMatch = source.match(/handler\.help\s*=\s*\[([^\]]*)\]/s);
    const commands = helpMatch ? stringValues(helpMatch[1]) : [];
    add(
        "help",
        "Help command metadata",
        helpMatch && commands.length ? "pass" : helpMatch ? "warn" : "fail",
        helpMatch
            ? commands.length
                ? `Static command names: ${commands.join(", ")}.`
                : "The help array is empty."
            : "Add a handler.help array with command names."
    );
    const tagsMatch = source.match(/handler\.tags\s*=\s*\[([^\]]*)\]/s);
    const tags = tagsMatch ? stringValues(tagsMatch[1]) : [];
    add(
        "tags",
        "Menu tags",
        tagsMatch && tags.length ? "pass" : tagsMatch ? "warn" : "fail",
        tagsMatch
            ? tags.length
                ? `Static tags: ${tags.join(", ")}.`
                : "The tags array is empty."
            : "Add a handler.tags array for menu grouping."
    );
    const command =
        /handler\.command\s*=\s*(?:\/(?:\\.|\[(?:\\.|[^\\\]])*\]|[^\/\\\[\n])+\/[a-z]*|["'][^"'\n]+["']|\[[^\]]*\])/s.test(
            source
        );
    add(
        "command",
        "Command matcher",
        command ? "pass" : "fail",
        command
            ? "A static RegExp, string, or array matcher was found."
            : "Add handler.command using the documented matcher contract."
    );
    const reply = source.match(/\bm\.reply\s*\(\s*(["'])(.*?)\1\s*\)/s);
    add(
        "reply",
        "Static reply path",
        reply ? "pass" : "warn",
        reply
            ? `A literal reply path was found: ${reply[2]}.`
            : "No literal m.reply call was found. Other handler behavior is not predicted."
    );

    const hasInit = /handler\.init\s*=/.test(source);
    const hasCleanup = /handler\.cleanup\s*=/.test(source);
    add(
        "lifecycle",
        "Lifecycle cleanup",
        hasInit && !hasCleanup ? "warn" : "pass",
        hasInit && !hasCleanup
            ? "An init hook is present without a static cleanup hook."
            : hasCleanup
              ? "A cleanup hook is present for reload and shutdown review."
              : "No init hook was found; no cleanup pairing is required by this check."
    );

    const risky: Array<[string, RegExp]> = [
        ["dynamic evaluation", /\beval\s*\(|\bnew\s+Function\b/],
        ["process or shell access", /\bchild_process\b|\bBun\.spawn\b|\bprocess\s*\./],
        ["file-system access", /\bnode:fs\b|\bBun\.file\b|\breadFile\s*\(|\bwriteFile\s*\(/],
        ["network access", /\bfetch\s*\(|\bhttps?\.request\s*\(/],
    ];
    const flagged = risky.filter(([, pattern]) => pattern.test(source)).map(([label]) => label);
    add(
        "review",
        "Host-capability review",
        flagged.length ? "warn" : "pass",
        flagged.length
            ? `Static patterns flagged ${flagged.join(", ")}. Review the real plugin; nothing was executed.`
            : "No listed evaluation, shell, file-system, or network patterns were found. This is not a security guarantee."
    );

    return {
        valid: checks.every((check) => check.status !== "fail"),
        checks,
        commands,
        staticResponse: reply?.[2] ?? null,
    };
}
