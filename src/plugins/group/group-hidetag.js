/**
 * @file Hidetag command handler
 * @module plugins/group/hidetag
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { runJob } from "#lib/converter.js";
import { join } from "node:path";

const MAX_BYTES = 100 * 1024 * 1024;

const mediaContent = ({ type, content }, url, caption) => {
    const { mimetype, fileName, gifPlayback } = content;
    
    switch (type) {
        case "imageMessage":
        case "stickerMessage":
            return { image: { url }, caption };
        case "videoMessage":
            return { video: { url }, caption, gifPlayback: !!gifPlayback };
        case "ptvMessage":
            return { video: { url }, ptv: true };
        case "audioMessage":
            return { audio: { url }, mimetype, ptt: true };
        default:
            return { document: { url }, mimetype, fileName: fileName || "file", caption };
    }
};

let handler = async (m, { text, sock }) => {
    const q = m.quoted || m;
    const media = q.media;
    
    const msg = "@all" + (text ? " " + text : "");
    const contextInfo = { nonJidMentions: 1 };
    const opt = { quoted: m, contextInfo };
    
    if (!media) {
        await sock.sendMessage(m.chat, { text: msg, contextInfo }, opt);
        return;
    }
    
    await runJob(async (dir) => {
        const file = await q.saveTo(join(dir, "media"), MAX_BYTES);
        await sock.sendMessage(m.chat, { ...mediaContent(media, file, msg), contextInfo }, opt);
    });
};

handler.help = ["hidetag"];
handler.tags = ["group"];
handler.command = /^(hidetag|ht|h)$/i;
handler.group = true;
handler.admin = true;

export default handler;