/**
 * @file OS command handler
 * @module plugins/info/os
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { readFile, statfs } from "node:fs/promises";
import os from "node:os";
import type { PluginHandler } from "../../types/index.ts";

const formatBytes = (bytes: number): string => {
    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit++;
    }
    return `${value.toFixed(unit ? 2 : 0)} ${units[unit]}`;
};

const formatUptime = (seconds: number): string => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return [days && `${days}d`, hours && `${hours}h`, `${minutes}m`].filter(Boolean).join(" ");
};

const osName = async (): Promise<string> => {
    try {
        const release = await readFile("/etc/os-release", "utf8");
        const name = /^PRETTY_NAME="?([^"\n]+)"?$/m.exec(release)?.[1];
        if (name) return name;
    } catch {
        // /etc/os-release not available, fall back to os.type()
    }
    return `${os.type()} ${os.release()}`;
};

const storage = async (): Promise<string> => {
    try {
        const stats = await statfs(process.cwd());
        const total = stats.blocks * stats.bsize;
        const free = stats.bavail * stats.bsize;
        const used = total - free;
        const percent = total ? Math.round((used / total) * 100) : 0;
        return `${formatBytes(used)} / ${formatBytes(total)} (${percent}%)`;
    } catch {
        return "unknown";
    }
};

const handler: PluginHandler = async (m) => {
    const cpus = os.cpus();
    await m.reply(
        [
            `OS: ${await osName()}`,
            `Platform: ${os.platform()}`,
            `Architecture: ${os.arch()}`,
            `Hostname: ${os.hostname()}`,
            `Kernel: ${os.release()}`,
            `Uptime: ${formatUptime(os.uptime())}`,
            `CPU: ${cpus[0]?.model.trim() || "unknown"}`,
            `CPU Cores: ${cpus.length}`,
            `Total Memory: ${formatBytes(os.totalmem())}`,
            `Free Memory: ${formatBytes(os.freemem())}`,
            `Storage: ${await storage()}`,
        ].join("\n")
    );
};

handler.help = ["os"];
handler.tags = ["info"];
handler.command = /^(os)$/i;

export default handler;
