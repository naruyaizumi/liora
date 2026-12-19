
/**
 * @file Eval (evaluation) command handler
 * @module plugins/owner/eval
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { inspect } from "node:util";

/**
 * Evaluates JavaScript code with owner-only access
 * @async
 * @function handler
 * @param {Object} m - Message object
 * @param {Object} param1 - Destructured parameters
 * @param {Object} param1.sock - Connection object
 * @param {string} param1.noPrefix - Message text without prefix
 * @param {boolean} param1.isOwner - Whether user is bot owner
 * @returns {Promise<void>}
 */
let handler = async (m, { sock, noPrefix, isOwner }) => {
    if (!isOwner) return;

    const t = noPrefix;
    let r;

    try {
        if (m.text.startsWith("=>")) {
            r = await eval(`(async () => { return ${t} })()`);
        } else {
            r = await eval(`(async () => { ${t} })()`);
        }
    } catch (e) {
        r = e;
    }

    let out;

    if (
        Array.isArray(r) &&
        r.every((i) => i && typeof i === "object" && !Array.isArray(i))
    ) {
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
