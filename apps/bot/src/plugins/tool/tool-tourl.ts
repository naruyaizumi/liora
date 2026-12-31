/**
 * @file File upload to various servers command handler
 * @module plugins/tools/upload
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { createLimiter, withWorkspace } from "#lib/converter";
import type { MediaHit } from "#lib/converter";
import { providers, uploader } from "#lib/uploader";
import type { UploadAttempt } from "#lib/uploader";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import type { LioraSocket, PluginHandler, SerializedMessage } from "../../types/index.ts";

const MAX_BYTES = 100 * 1024 * 1024;
const uploadSlot = createLimiter(1, 20);

const formatSize = (bytes: number): string =>
    bytes > 1024 * 1024
        ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
        : `${(bytes / 1024).toFixed(2)} KB`;

const sendUrl = (sock: LioraSocket, m: SerializedMessage, text: string, url: string) =>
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

const failures = (attempts: UploadAttempt[]): string =>
    attempts
        .filter((a) => a.status === "error")
        .map((a) => `• ${a.provider}: ${a.error}`)
        .join("\n");

const handler: PluginHandler = async (m, { sock, args, usedPrefix, command }) => {
    const q = m.quoted?.media ? m.quoted : m;
    const media = q.media as MediaHit | null;
    const mime = media
        ? (media.content.mimetype as string | undefined) || "application/octet-stream"
        : "";

    const pick = args[0]?.toString().match(/\d+/)?.[0];
    const provider = pick ? providers.find((p) => String(p.id) === pick) : null;

    if (pick && !provider) {
        await m.reply(`Invalid server (1-${providers.length})`);
        return;
    }

    if (!mime) {
        if (pick) {
            await m.reply("Reply to media");
            return;
        }

        const list = providers
            .map((p) => `${p.id}. ${p.label}${p.note ? ` (${p.note})` : ""}`)
            .join("\n");
        await m.reply(`*Upload Server*\n\n${list}\n\nEx: ${usedPrefix + command} 1`);
        return;
    }

    if (provider?.accepts && !mime.startsWith(provider.accepts)) {
        await m.reply(`${provider.label}: ${provider.note}`);
        return;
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
            await m.reply(`Upload failed.\nSize: ${size}\n\n${failures(res.attempts)}`);
            return;
        }

        const [primary] = res.attempts;
        const caption =
            provider && primary.provider !== res.provider
                ? `Uploaded\nPrimary: ${primary.provider} (failed: ${primary.error})\nFallback: ${res.provider}\nSize: ${size}`
                : `Uploaded\nServer: ${res.provider}\nSize: ${size}`;

        await sendUrl(sock, m, caption, res.url as string);
        return;
    } catch (e) {
        const err = e as Error;
        global.logger.error({ error: err?.message, stack: err?.stack }, "Upload error");
        await m.reply(`Upload error: ${err.message}`);
        return;
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["upload"];
handler.tags = ["tools"];
handler.command = /^(tourl|url|upload)$/i;

export default handler;
