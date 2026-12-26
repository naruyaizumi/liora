
/**
 * @file File upload to various servers command handler
 * @module plugins/tools/upload
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { createLimiter, withWorkspace } from "#lib/converter.js";
import { providers, uploader } from "#lib/uploader.js";
import { stat } from "node:fs/promises";
import { join } from "node:path";

const MAX_BYTES = 100 * 1024 * 1024;
const uploadSlot = createLimiter(1, 20);

const formatSize = (bytes) =>
    bytes > 1024 * 1024
        ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
        : `${(bytes / 1024).toFixed(2)} KB`;

const sendUrl = (sock, m, text, url) =>
    sock.sendMessage(
        m.chat,
        {
            interactive: {
                body: text,
                nativeFlow: {
                    buttons: [
                        { type: "cta_copy", text: "Copy URL", code: url },
                        { type: "cta_url", text: "Open URL", url },
                    ],
                },
            },
        },
        { quoted: m }
    );

const failures = (attempts) =>
    attempts
        .filter((a) => a.status === "error")
        .map((a) => `• ${a.provider}: ${a.error}`)
        .join("\n");

let handler = async (m, { sock, args, usedPrefix, command }) => {
    const q = m.quoted?.media ? m.quoted : m;
    const mime = q.media ? q.media.content.mimetype || "application/octet-stream" : "";

    const pick = args[0]?.toString().match(/\d+/)?.[0];
    const provider = pick ? providers.find((p) => String(p.id) === pick) : null;

    if (pick && !provider) return m.reply(`Invalid server (1-${providers.length})`);

    if (!mime) {
        if (pick) return m.reply("Reply to media");

        const list = providers
            .map((p) => `${p.id}. ${p.label}${p.note ? ` (${p.note})` : ""}`)
            .join("\n");
        return m.reply(`*Upload Server*\n\n${list}\n\nEx: ${usedPrefix + command} 1`);
    }

    if (provider?.accepts && !mime.startsWith(provider.accepts)) {
        return m.reply(`${provider.label}: ${provider.note}`);
    }

    try {
        await global.loading(m, sock);

        const { size, res } = await uploadSlot(() =>
            withWorkspace(async (dir) => {
                const file = await q.saveTo(join(dir, "upload"), MAX_BYTES);

                return {
                    size: formatSize((await stat(file)).size),
                    res: await uploader(file, provider?.id),
                };
            })
        );

        if (!res.success) {
            global.logger.warn({ attempts: res.attempts }, "Upload failed on all servers");
            return await m.reply(`Upload failed.\nSize: ${size}\n\n${failures(res.attempts)}`);
        }

        const [primary] = res.attempts;
        const caption =
            provider && primary.provider !== res.provider
                ? `Uploaded\nPrimary: ${primary.provider} (failed: ${primary.error})\nFallback: ${res.provider}\nSize: ${size}`
                : `Uploaded\nServer: ${res.provider}\nSize: ${size}`;

        return await sendUrl(sock, m, caption, res.url);
    } catch (e) {
        global.logger.error({ error: e?.message, stack: e?.stack }, "Upload error");
        return m.reply(`Upload error: ${e.message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["upload"];
handler.tags = ["tools"];
handler.command = /^(tourl|url|upload)$/i;

export default handler;
