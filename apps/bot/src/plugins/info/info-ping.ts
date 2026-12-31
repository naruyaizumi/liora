/**
 * @file Ping command handler
 * @module plugins/info/ping
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import type { PluginHandler } from "../../types/index.ts";

const handler: PluginHandler = async (m, { sock }) => {
    await sock.sendMessage(m.chat, { text: "PONG 🏓" });
};

handler.help = ["ping"];
handler.tags = ["info"];
handler.command = /^(ping)$/i;

export default handler;
