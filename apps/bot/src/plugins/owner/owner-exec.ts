/**
 * @file Terminal command handler
 * @module plugins/owner/terminal
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { PluginHandler } from "../../types/index.ts";

const execFileAsync = promisify(execFile);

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
        const result = await execFileAsync("bash", ["-lc", cmd], {
            cwd: flags.cwd || undefined,
            env: {
                ...process.env,
                ...flags.env,
            },
            timeout: flags.timeout || 0,
            encoding: "buffer",
            maxBuffer: 50 * 1024 * 1024,
        });

        const stdout = result.stdout?.toString() || "";
        const stderr = result.stderr?.toString() || "";

        if (!flags.quiet) {
            if (stdout) process.stdout.write(stdout);
            if (stderr) process.stderr.write(stderr);
        }

        const output = [stdout, stderr].filter(Boolean).join("\n");

        const parts = [cmd, "─".repeat(30)];

        parts.push(output.trim() || "(no output)");

        const foot: string[] = [];

        if (flags.cwd) {
            foot.push(`📁 ${flags.cwd}`);
        }

        if (foot.length > 0) {
            parts.push("", foot.join(" • "));
        }

        out = parts.join("\n");
    } catch (e) {
        const err = e as {
            stdout?: Buffer | string;
            stderr?: Buffer | string;
            code?: number | string;
            killed?: boolean;
            message?: string;
        };
        const stdout = err.stdout?.toString() || "";
        const stderr = err.stderr?.toString() || "";

        if (err.stdout !== undefined || err.stderr !== undefined) {
            if (!flags.quiet) {
                if (stdout) process.stdout.write(stdout);
                if (stderr) process.stderr.write(stderr);
            }

            const exit = typeof err.code === "number" ? err.code : err.killed ? 124 : 1;

            const output = [stdout, stderr].filter(Boolean).join("\n");

            const parts = [cmd, "─".repeat(30), output.trim() || "(no output)"];

            const foot: string[] = [];

            if (exit !== 0) {
                foot.push(`Exit: ${exit}`);
            }

            if (flags.cwd) {
                foot.push(`📁 ${flags.cwd}`);
            }

            if (foot.length > 0) {
                parts.push("", foot.join(" • "));
            }

            out = parts.join("\n");
        } else {
            out = [cmd, "─".repeat(30), `Error: ${err.message || String(e)}`].join("\n");
        }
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
