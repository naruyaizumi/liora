/**
 * @file OS and memory usage command handler
 * @module plugins/info/os
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { readFile, statfs } from "node:fs/promises";
import os from "node:os";

const formatBytes = (bytes) => {
    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit++;
    }
    return `${value.toFixed(unit ? 2 : 0)} ${units[unit]}`;
};

const formatUptime = (seconds) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return [days && `${days}d`, hours && `${hours}h`, `${minutes}m`]
        .filter(Boolean)
        .join(" ");
};

const osName = async () => {
    try {
        const release = await readFile("/etc/os-release", "utf8");
        const name = /^PRETTY_NAME="?([^"\n]+)"?$/m.exec(release)?.[1];
        if (name) return name;
    } catch {}
    return `${os.type()} ${os.release()}`;
};

const storage = async () => {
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

let handler = async (m, { command }) => {
    if (command === "rrs") {
        const usage = process.memoryUsage();
        return m.reply(
            [
                `RSS: ${formatBytes(usage.rss)}`,
                `Heap Total: ${formatBytes(usage.heapTotal)}`,
                `Heap Used: ${formatBytes(usage.heapUsed)}`,
                `External: ${formatBytes(usage.external)}`,
                `Array Buffers: ${formatBytes(usage.arrayBuffers)}`,
            ].join("\n")
        );
    }

    const cpus = os.cpus();
    return m.reply(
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

handler.help = ["os", "rrs"];
handler.tags = ["info"];
handler.command = /^(os|rrs)$/i;

export default handler;
