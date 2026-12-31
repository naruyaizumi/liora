/**
 * @file Terminal command handler
 * @module plugins/owner/terminal
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import type { PluginHandler } from "../../types/index.ts";

const MAX_OUTPUT = 50 * 1024 * 1024;

const readCapped = async (
    stream: ReadableStream<Uint8Array>,
    onOverflow: () => void
): Promise<string> => {
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > MAX_OUTPUT) {
            onOverflow();
            break;
        }
        chunks.push(value);
    }
    return Buffer.concat(chunks).toString();
};

const blocked = [
    "rm -rf /",
    "rm -rf *",
    "rm --no-preserve-root -rf /",
    "mkfs.ext4",
    "dd if=",
    "chmod 777 /",
    "chown root:root /",
    "mv /",
    "cp /",
    "shutdown",
    "reboot",
    "poweroff",
    "halt",
    "kill -9 1",
    ">:(){ :|: & };:",
];

const handler: PluginHandler = async (m, { sock, isOwner }) => {
    if (!isOwner) return;

    const txt = m.text || "";
    if (!txt.startsWith("$ ")) return;

    let cmd = txt.slice(2).trim();
    if (!cmd) return;

    const flags: {
        cwd: string | null;
        env: Record<string, string>;
        quiet: boolean;
        timeout: number | null;
    } = {
        cwd: null,
        env: {},
        quiet: true,
        timeout: null,
    };

    const re = /^--(\w+)(?:=(.+?))?(?:\s+|$)/;

    while (re.test(cmd)) {
        const match = cmd.match(re)!;
        const [all, f, v] = match;

        if (f === "cwd") {
            flags.cwd = v;
        } else if (f === "env") {
            const i = v.indexOf("=");

            if (i !== -1) {
                const k = v.slice(0, i);
                const val = v.slice(i + 1);
                flags.env[k] = val;
            }
        } else if (f === "timeout") {
            flags.timeout = parseInt(v, 10);
        } else if (f === "verbose") {
            flags.quiet = false;
        }

        cmd = cmd.slice(all.length);
    }

    if (blocked.some((b) => cmd.startsWith(b))) {
        await sock.sendMessage(m.chat, {
            text: ["Command blocked", `> ${cmd}`].join("\n"),
        });
        return;
    }

    let out: string;

    try {
        const proc = Bun.spawn(["bash", "-lc", cmd], {
            cwd: flags.cwd || undefined,
            env: { ...process.env, ...flags.env },
            stdout: "pipe",
            stderr: "pipe",
        });

        let killed = false;
        const kill = (): void => {
            killed = true;
            proc.kill("SIGKILL");
        };
        const timer = flags.timeout ? setTimeout(kill, flags.timeout) : undefined;

        const [stdout, stderr, code] = await Promise.all([
            readCapped(proc.stdout, kill),
            readCapped(proc.stderr, kill),
            proc.exited,
        ]);
        if (timer) clearTimeout(timer);

        if (!flags.quiet) {
            if (stdout) process.stdout.write(stdout);
            if (stderr) process.stderr.write(stderr);
        }

        const output = [stdout, stderr].filter(Boolean).join("\n");
        const exit = killed ? 124 : code;

        const parts = [cmd, "─".repeat(30), output.trim() || "(no output)"];
        const foot: string[] = [];

        if (exit !== 0) foot.push(`Exit: ${exit}`);
        if (flags.cwd) foot.push(`📁 ${flags.cwd}`);
        if (foot.length > 0) parts.push("", foot.join(" • "));

        out = parts.join("\n");
    } catch (e) {
        out = [cmd, "─".repeat(30), `Error: ${(e as Error).message || String(e)}`].join("\n");
    }

    await sock.sendMessage(m.chat, { text: out });
};

/**
 * Custom prefix pattern for terminal commands
 */
handler.customPrefix = /^\$ /;

/**
 * Command metadata
 */
handler.command = /(?:)/i;

export default handler;
