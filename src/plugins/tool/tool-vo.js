/**
 * @file View once converter (make and read view once media)
 * @module plugins/tools/vo
 * @license Apache-2.0
 * @author Naruya Izumi
 */

const KINDS = {
    imageMessage: "image",
    videoMessage: "video",
    audioMessage: "audio",
};

const VIEW_ONCE_TYPES = new Set([
    "viewOnceMessage",
    "viewOnceMessageV2",
    "viewOnceMessageV2Extension",
]);

const isViewOnce = (target) =>
    VIEW_ONCE_TYPES.has(target?.mtype) || target?.media?.content?.viewOnce === true;

const usage = (prefix, command) =>
    `*View Once*\n\n` +
    `*Usage:*\n` +
    `│ • ${prefix + command} - Image/video/audio to view once\n` +
    `│ • ${prefix + command} r - Reply to view once media to read it as regular media\n\n` +
    `*Note:* Attach the media or reply to it`;

let handler = async (m, { sock, args, usedPrefix, command }) => {
    const read = (args[0] || "").toLowerCase() === "r";
    const target = m.quoted?.media ? m.quoted : m.media ? m : null;

    if (!target || (args.length && !read)) return m.reply(usage(usedPrefix, command));

    const kind = KINDS[target.media.type];
    if (!kind) return m.reply("Supported: image, video, audio");

    if (read && !isViewOnce(target)) {
        return m.reply("Reply to a view once message first");
    }

    if (!read && isViewOnce(target)) {
        return m.reply(`That media is already view once, use ${usedPrefix + command} r to read it`);
    }

    try {
        await global.loading(m, sock);

        const stored = read && m.quoted ? sock.store?.find(m.chat, target.id) : null;
        let buffer = stored?.message ? await sock.downloadMedia(stored) : Buffer.alloc(0);
        if (!buffer.length) buffer = await target.download();
        if (!buffer.length) throw new Error("Download failed");

        const { caption, mimetype, ptt } = target.media.content;
        const content =
            kind === "audio"
                ? { audio: buffer, mimetype, ptt: !!ptt }
                : { [kind]: buffer, ...(caption ? { caption } : {}) };

        if (!read) content.viewOnce = true;

        await sock.sendMessage(m.chat, content, { quoted: m });
    } catch (e) {
        global.logger.error({ error: e?.message, stack: e?.stack }, "vo failed");
        await m.reply(`Error: ${e.message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["vo"];
handler.tags = ["tools"];
handler.command = /^(vo)$/i;

export default handler;
