/**
 * @file YouTube downloader and search
 * @module plugins/downloader/play
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { runJob, toOpus } from "#lib/converter";
import { api } from "#lib/downloader";
import { safeFetch } from "#lib/fetch";
import { join } from "node:path";
import type { LioraSocket, PluginHandler, SerializedMessage } from "../../types/index.ts";

const YT_REGEX =
    /^(https?:\/\/)?((www|m|music)\.)?(youtube(-nocookie)?\.com\/(watch\?v=|shorts\/|live\/)|youtu\.be\/)[\w-]+(\S+)?$/i;
const OPUS_MIME = "audio/ogg; codecs=opus";
const DOWNLOAD_TIMEOUT_MS = 90_000;
const MAX_BYTES = 100 * 1024 * 1024;

const extractUrl = (text: string | undefined): string | null => {
    if (!text) return null;
    const match = text.match(YT_REGEX);
    return match ? match[0] : null;
};

const sendVoice = (sock: LioraSocket, m: SerializedMessage, mp3Url: string) =>
    runJob(async (dir) => {
        const file = join(dir, "source");
        await safeFetch(mp3Url, {
            file,
            maxBytes: MAX_BYTES,
            timeoutMs: 30_000,
            deadlineMs: DOWNLOAD_TIMEOUT_MS,
        });

        const url = (await toOpus(file, {
            maxSeconds: 0,
            output: join(dir, "output.ogg"),
        })) as string;

        await sock.sendMessage(
            m.chat,
            { audio: { url }, mimetype: OPUS_MIME, ptt: true },
            { quoted: m }
        );
    });

interface YtSearchEntry {
    link: string;
    title: string;
    channel?: string;
    duration?: string;
    imageUrl?: string;
}

const handler: PluginHandler = async (m, { sock, args, usedPrefix, command }) => {
    let raw = args.join(" ").trim();

    if (!raw && m.quoted?.text) {
        raw = m.quoted.text.trim();
    }

    if (!raw) {
        await m.reply(
            `*YouTube Downloader*\n\n` +
                `*Usage:*\n` +
                `│ • ${usedPrefix + command} <query> - Search & play audio\n` +
                `│ • ${usedPrefix + command} <url> - Convert to voice note\n` +
                `│ • ${usedPrefix + command} v <url> - Download as MP4\n` +
                `│ • ${usedPrefix + command} s <query> - Search videos\n\n` +
                `*Note:* Supports reply to YouTube link`
        );
        return;
    }

    if (m.quoted?.text) {
        const qUrl = extractUrl(m.quoted.text);
        if (qUrl && !extractUrl(raw)) {
            if (/^v$/i.test(raw)) {
                raw = `v ${qUrl}`;
            } else if (!raw.match(/^[vs]\s/i)) {
                raw = qUrl;
            }
        }
    }

    await global.loading(m, sock);

    try {
        // .play v <url> → download MP4 (pake API ytmp4)
        if (/^v\s+/i.test(raw)) {
            const url = raw.replace(/^v\s+/i, "").trim();
            const ytUrl = extractUrl(url);
            if (!ytUrl) {
                await m.reply("Invalid YouTube URL");
                return;
            }

            const apiUrl = `https://api-faa.my.id/faa/ytmp4?url=${encodeURIComponent(ytUrl)}`;
            const data = await api(apiUrl);

            if (!data.status || !data.result) {
                throw new Error(data.message || "API error");
            }

            const { download_url } = data.result as { download_url: string };

            await sock.sendMessage(
                m.chat,
                {
                    video: { url: download_url },
                    mimetype: "video/mp4",
                },
                { quoted: m }
            );
        }
        // .play s <query> → search
        else if (/^s\s+/i.test(raw)) {
            const query = raw.replace(/^s\s+/i, "").trim();
            if (!query) {
                await m.reply(`Usage: ${usedPrefix + command} s <query>`);
                return;
            }

            const apiUrl = `https://api-faa.my.id/faa/youtube?q=${encodeURIComponent(query)}`;
            const data = await api(apiUrl);
            const vids = data.result as YtSearchEntry[] | undefined;

            if (!data.status || !vids || vids.length === 0) {
                await m.reply(`No results for "${query}"`);
                return;
            }

            const rows = vids.map((v) => ({
                id: `.play ${v.link}`,
                title: v.title,
                description: `${v.channel || "-"} • ${v.duration || "-"}`,
            }));

            await sock.sendMessage(
                m.chat,
                {
                    list: {
                        ...(vids[0]?.imageUrl && { header: { image: { url: vids[0].imageUrl } } }),
                        title: `YouTube Search Results`,
                        body: `*YouTube Search Results*\n\n*Select a video below*\n\n*Query:* ${query}\n*Found:* ${vids.length} results`,
                        footer: `Search results for "${query}"`,
                        buttonText: `Select Video (${vids.length})`,
                        sections: [
                            {
                                title: `Results (${vids.length})`,
                                rows,
                            },
                        ],
                    },
                },
                { quoted: m }
            );
        }
        // .play <url> → voice note
        else if (extractUrl(raw)) {
            const ytUrl = extractUrl(raw)!;
            const apiUrl = `https://api-faa.my.id/faa/ytmp3?url=${encodeURIComponent(ytUrl)}`;

            const data = await api(apiUrl);

            if (!data.status || !data.result) {
                throw new Error(data.message || "API error");
            }

            const { mp3 } = data.result as { mp3: string };

            await sendVoice(sock, m, mp3);
        }
        // .play <query> → search & play audio as voice note
        else {
            const query = encodeURIComponent(raw);
            const apiUrl = `https://api-faa.my.id/faa/ytplay?query=${query}`;

            const data = await api(apiUrl);

            if (!data.status || !data.result) {
                throw new Error(data.message || "API error");
            }

            const { mp3 } = data.result as { mp3: string };

            await sendVoice(sock, m, mp3);
        }
    } catch (e) {
        const err = e as Error;
        global.logger.error({ error: err?.message, stack: err?.stack }, "play failed");
        await m.reply(`Error: ${err.message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["play"];
handler.tags = ["downloader"];
handler.command = /^(play|p)$/i;

export default handler;
