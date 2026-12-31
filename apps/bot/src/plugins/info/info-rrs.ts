/**
 * @file Memory usage command handler
 * @module plugins/info/rrs
 * @license Apache-2.0
 * @author Naruya Izumi
 */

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

const handler: PluginHandler = async (m) => {
    const usage = process.memoryUsage();
    await m.reply(
        [
            `RSS: ${formatBytes(usage.rss)}`,
            `Heap Total: ${formatBytes(usage.heapTotal)}`,
            `Heap Used: ${formatBytes(usage.heapUsed)}`,
            `External: ${formatBytes(usage.external)}`,
            `Array Buffers: ${formatBytes(usage.arrayBuffers)}`,
        ].join("\n")
    );
};

handler.help = ["rrs"];
handler.tags = ["info"];
handler.command = /^(rrs)$/i;

export default handler;
