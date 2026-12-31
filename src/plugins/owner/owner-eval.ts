/**
 * @file Eval (evaluation) command handler
 * @module plugins/owner/eval
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { inspect } from "node:util";
import type { PluginHandler } from "../../types/index.ts";

const handler: PluginHandler = async (m, { sock, noPrefix, isOwner }) => {
    if (!isOwner) return;

    const t = noPrefix;
    let r: unknown;

    try {
        if (m.text.startsWith("=>")) {
            r = await eval(`(async () => { return ${t} })()`);
        } else {
            r = await eval(`(async () => { ${t} })()`);
        }
    } catch (e) {
        r = e;
    }

    let out: string;

    if (Array.isArray(r) && r.every((i) => i && typeof i === "object" && !Array.isArray(i))) {
        out = inspect(r, {
            depth: null,
            maxArrayLength: null,
        });
    } else if (typeof r === "string") {
        out = r;
    } else {
        out = inspect(r, {
            depth: null,
            maxArrayLength: null,
        });
    }

    await sock.sendMessage(m.chat, { text: out });
};

handler.customPrefix = /^=?> /;
handler.command = /(?:)/i;

export default handler;
