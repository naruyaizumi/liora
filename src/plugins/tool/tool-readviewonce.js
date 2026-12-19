/**
 * @experimental
 * @status UNRESOLVED
 *
 * This feature is still under experimentation.
 * The View Once media retrieval mechanism has not been fully figured out,
 * and no reliable solution has been found yet.
 *
 * Currently unavailable for use until further investigation
 * and a working solution is implemented.
 */

/**
 * @file Read view-once media command handler
 * @module plugins/tools/readviewonce
 * @license Apache-2.0
 * @author Naruya Izumi
 */

/*
const UNAVAILABLE =
    "WhatsApp no longer includes the media when a view-once message is replied to (empty media key), so it cannot be recovered this way.";

const KINDS = { imageMessage: "image", videoMessage: "video", audioMessage: "audio" };

let handler = async (m, { sock, usedPrefix, command }) => {
    try {
        const q = m.quoted;
        if (!q) throw new Error(`Reply to a view-once message with ${usedPrefix}${command}`);

        const env = q.mediaMessage;
        const key = Object.keys(KINDS).find((k) => env?.[k]);
        const node = key && env[key];

        const viewOnce = !!node?.viewOnce || /^viewOnce/.test(q.mtype || "");
        if (!node && !viewOnce) throw new Error("No media in the replied message");
        if (!viewOnce) throw new Error("Not view-once");
        if (!node?.mediaKey?.length) throw new Error(UNAVAILABLE);

        const buf = await q.download();
        if (!buf?.length) throw new Error("Download failed");

        const mentions = node.contextInfo?.mentionedJid;

        await sock.sendMessage(
            m.chat,
            {
                [KINDS[key]]: buf,
                mimetype: node.mimetype,
                caption: node.caption || q.text || "",
                ...(mentions?.length && { mentions }),
            },
            { quoted: m }
        );
    } catch (e) {
        await m.reply(`Error: ${e.message}`);
    }
};

handler.help = ["readviewonce"];
handler.tags = ["tools"];
handler.command = /^(read(view(once)?)?|rvo)$/i;

export default handler;
*/