/**
 * @file YouTube downloader and search
 * @module plugins/downloader/play
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { toOpus } from "#lib/converter.js";

const YT_REGEX = /^(https?:\/\/)?((www|m|music)\.)?(youtube(-nocookie)?\.com\/(watch\?v=|shorts\/|live\/)|youtu\.be\/)[\w-]+(\S+)?$/i;
const OPUS_MIME = "audio/ogg; codecs=opus";
const DOWNLOAD_TIMEOUT_MS = 90_000;
const API_TIMEOUT_MS = 30_000;

const fetchJson = async (url) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`API returned HTTP ${res.status}`);

    try {
        return await res.json();
    } catch {
        throw new Error("API returned invalid JSON");
    }
};

const extractUrl = (text) => {
    if (!text) return null;
    const match = text.match(YT_REGEX);
    return match ? match[0] : null;
};

const sendVoice = async (sock, m, mp3Url) => {
    const res = await fetch(mp3Url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);

    const audio = await toOpus(Buffer.from(await res.arrayBuffer()), { maxSeconds: 0 });

    await sock.sendMessage(
        m.chat,
        {
            audio,
            mimetype: OPUS_MIME,
            ptt: true,
        },
        { quoted: m }
    );
};

let handler = async (m, { sock, args, usedPrefix, command }) => {
    let raw = args.join(" ").trim();

    if (!raw && m.quoted?.text) {
        raw = m.quoted.text.trim();
    }

    if (!raw) {
        return m.reply(
            `*YouTube Downloader*\n\n` +
            `*Usage:*\n` +
            `│ • ${usedPrefix + command} <query> - Search & play audio\n` +
            `│ • ${usedPrefix + command} <url> - Convert to voice note\n` +
            `│ • ${usedPrefix + command} v <url> - Download as MP4\n` +
            `│ • ${usedPrefix + command} s <query> - Search videos\n\n` +
            `*Note:* Supports reply to YouTube link`
        );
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
            const url = raw.replace(/^v\s+/i, '').trim();
            const ytUrl = extractUrl(url);
            if (!ytUrl) return m.reply("Invalid YouTube URL");

            const apiUrl = `https://api-faa.my.id/faa/ytmp4?url=${encodeURIComponent(ytUrl)}`;
            const data = await fetchJson(apiUrl);

            if (!data.status || !data.result) {
                throw new Error(data.message || 'API error');
            }

            await sock.sendMessage(m.chat, {
                video: { url: data.result.download_url },
                mimetype: "video/mp4",
            }, { quoted: m });
        }
        // .play s <query> → search
        else if (/^s\s+/i.test(raw)) {
            const query = raw.replace(/^s\s+/i, '').trim();
            if (!query) return m.reply(`Usage: ${usedPrefix + command} s <query>`);

            const apiUrl = `https://api-faa.my.id/faa/youtube?q=${encodeURIComponent(query)}`;
            const data = await fetchJson(apiUrl);

            if (!data.status || !data.result || data.result.length === 0) {
                return m.reply(`No results for "${query}"`);
            }

            const vids = data.result;
            const rows = vids.map((v, i) => ({
                header: `Result ${i + 1}`,
                title: v.title,
                description: `${v.channel || "-"} • ${v.duration || "-"}`,
                id: `.play ${v.link}`,
            }));

            await sock.sendMessage(m.chat, {
                interactive: {
                    ...(vids[0]?.imageUrl && { header: { image: { url: vids[0].imageUrl } } }),
                    body: `*YouTube Search Results*\n\n*Select a video below*\n\n*Query:* ${query}\n*Found:* ${vids.length} results`,
                    footer: `Search results for "${query}"`,
                    nativeFlow: {
                        buttons: [{
                            type: "single_select",
                            title: "Select Video",
                            sections: [{
                                title: `Results (${vids.length})`,
                                rows,
                            }],
                        }],
                    },
                },
            }, { quoted: m });
        }
        // .play <url> → voice note
        else if (extractUrl(raw)) {
            const ytUrl = extractUrl(raw);
            const apiUrl = `https://api-faa.my.id/faa/ytmp3?url=${encodeURIComponent(ytUrl)}`;

            const data = await fetchJson(apiUrl);

            if (!data.status || !data.result) {
                throw new Error(data.message || 'API error');
            }

            const { mp3 } = data.result;

            await sendVoice(sock, m, mp3);
        }
        // .play <query> → search & play audio as voice note
        else {
            const query = encodeURIComponent(raw);
            const apiUrl = `https://api-faa.my.id/faa/ytplay?query=${query}`;

            const data = await fetchJson(apiUrl);

            if (!data.status || !data.result) {
                throw new Error(data.message || 'API error');
            }

            const { mp3 } = data.result;

            await sendVoice(sock, m, mp3);
        }
    } catch (e) {
        global.logger.error({ error: e?.message, stack: e?.stack }, "play failed");
        m.reply(`Error: ${e.message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["play"];
handler.tags = ["downloader"];
handler.command = /^(play|p)$/i;

export default handler;