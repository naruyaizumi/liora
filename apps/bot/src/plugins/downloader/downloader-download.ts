/**
 * @file Universal downloader handler
 * @module plugins/downloader/download
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { generateWAMessage, generateWAMessageFromContent } from "baileys";
import type { AnyMessageContent, MessageGenerationOptions } from "baileys";
import { ext, tt, ig, pin, fb, tw, vd, mf, th, mg, sc, sp, yt, sf } from "#lib/downloader";
import type { LioraSocket, PluginHandler, SerializedMessage } from "../../types/index.ts";

interface PinMedia {
    type?: string;
    url: string;
    thumbnail?: string;
}

interface TwVideo {
    type?: string;
    resolusi?: string;
    url: string;
}

const sendAlbum = async (
    sock: LioraSocket,
    m: SerializedMessage,
    items: AnyMessageContent[]
): Promise<void> => {
    const count = (key: "image" | "video"): number =>
        items.filter((item) => (item as Record<string, unknown>)[key]).length;
    const ephemeralExpiration =
        (m.msg as { contextInfo?: { expiration?: number } } | null)?.contextInfo?.expiration ||
        undefined;

    const parent = generateWAMessageFromContent(
        m.chat,
        {
            albumMessage: {
                expectedImageCount: count("image"),
                expectedVideoCount: count("video"),
            },
            messageContextInfo: { messageSecret: crypto.getRandomValues(new Uint8Array(32)) },
        },
        { userJid: sock.user!.id, quoted: m, ephemeralExpiration }
    );

    await sock.relayMessage(parent.key.remoteJid as string, parent.message!, {
        messageId: parent.key.id as string,
    });

    for (let i = 0; i < items.length; i++) {
        const child = await generateWAMessage(m.chat, items[i], {
            upload: sock.waUploadToServer,
            ephemeralExpiration,
        } as MessageGenerationOptions);

        child.message!.messageContextInfo = {
            messageSecret: crypto.getRandomValues(new Uint8Array(32)),
            messageAssociation: { associationType: 1, parentMessageKey: parent.key },
        };

        await sock.relayMessage(child.key.remoteJid as string, child.message!, {
            messageId: child.key.id as string,
        });

        if (i < items.length - 1) await new Promise<void>((r) => setTimeout(r, 100));
    }
};

const handler: PluginHandler = async (m, { sock, args, usedPrefix, command }) => {
    let raw = args.join(" ").trim();

    if (!raw && m.quoted?.text) {
        raw = m.quoted.text;
    }

    if (!raw) {
        await m.reply(`*Universal Downloader*

*Supported Platforms:*
TikTok • Instagram • Pinterest • Facebook
Twitter/X • Threads • Videy • Mega
SoundCloud • Spotify • YouTube • Sfile
MediaFire

*Usage:* ${usedPrefix + command} <url>
*Note:* Reply to a link also works`);
        return;
    }

    const url = ext(raw);
    if (!url) {
        await m.reply("Invalid URL. Please provide a valid link from supported platforms.");
        return;
    }

    await global.loading(m, sock);

    try {
        switch (url.type) {
            case "tt": {
                const r = await tt(url.url);

                if (r.type === "video") {
                    await sock.sendMessage(
                        m.chat,
                        {
                            video: { url: r.data as string },
                            mimetype: "video/mp4",
                        },
                        { quoted: m }
                    );
                } else if (r.type === "audio") {
                    await sock.sendMessage(
                        m.chat,
                        {
                            audio: { url: r.data as string },
                            mimetype: "audio/mpeg",
                        },
                        { quoted: m }
                    );
                } else if (r.type === "image") {
                    const data = r.data as string[];
                    if (!data || data.length === 0) throw new Error("No image data found");

                    if (data.length === 1) {
                        await sock.sendMessage(
                            m.chat,
                            {
                                image: {
                                    url: data[0],
                                },
                            },
                            { quoted: m }
                        );
                    } else {
                        await sendAlbum(
                            sock,
                            m,
                            data.map((img, i) => ({
                                image: { url: img },
                                caption: `${i + 1}/${data.length}`,
                            }))
                        );
                    }
                }
                break;
            }

            case "ig": {
                const { urls, isVideo } = (await ig(url.url)) as unknown as {
                    urls: string[];
                    isVideo?: boolean;
                };

                if (!urls || urls.length === 0) throw new Error("No media found");

                if (urls.length === 1) {
                    if (isVideo) {
                        await sock.sendMessage(
                            m.chat,
                            {
                                video: { url: urls[0] },
                                mimetype: "video/mp4",
                            },
                            { quoted: m }
                        );
                    } else {
                        await sock.sendMessage(
                            m.chat,
                            {
                                image: { url: urls[0] },
                            },
                            { quoted: m }
                        );
                    }
                } else {
                    await sendAlbum(
                        sock,
                        m,
                        urls.map((img, i) => ({
                            ...(isVideo
                                ? {
                                      video: { url: img },
                                      mimetype: "video/mp4",
                                  }
                                : { image: { url: img } }),
                            caption: `${i + 1}/${urls.length}`,
                        }))
                    );
                }
                break;
            }

            case "pin": {
                const meds = (await pin(url.url)) as PinMedia[] | null;

                if (!meds || meds.length === 0) throw new Error("No media found");

                const imgs = meds.filter((md) => md.type === "image");

                if (imgs.length > 0) {
                    if (imgs.length === 1) {
                        await sock.sendMessage(
                            m.chat,
                            {
                                image: {
                                    url: imgs[0].url,
                                },
                            },
                            { quoted: m }
                        );
                    } else {
                        await sendAlbum(
                            sock,
                            m,
                            imgs.map((img, i) => ({
                                image: { url: img.url },
                                caption: `${i + 1}/${imgs.length}`,
                            }))
                        );
                    }
                } else {
                    const vid = meds.find((md) => md.type === "video");
                    const gif = meds.find((md) => md.type === "gif");

                    if (vid) {
                        await sock.sendMessage(
                            m.chat,
                            {
                                video: { url: vid.url },
                                mimetype: "video/mp4",
                            },
                            { quoted: m }
                        );
                    } else if (gif) {
                        await sock.sendMessage(
                            m.chat,
                            {
                                video: { url: gif.url },
                                gifPlayback: true,
                            },
                            { quoted: m }
                        );
                    }
                }
                break;
            }

            case "fb": {
                const med = (await fb(url.url)) as {
                    video_hd?: string;
                    video_sd?: string;
                    photo_image?: string;
                };
                const vu = med.video_hd || med.video_sd;

                if (vu) {
                    await sock.sendMessage(
                        m.chat,
                        {
                            video: { url: vu },
                            mimetype: "video/mp4",
                        },
                        { quoted: m }
                    );
                } else if (med.photo_image) {
                    await sock.sendMessage(
                        m.chat,
                        {
                            image: {
                                url: med.photo_image,
                            },
                        },
                        { quoted: m }
                    );
                } else {
                    throw new Error("No downloadable media found in this Facebook post");
                }
                break;
            }

            case "tw": {
                const r = await tw(url.url);

                if (r.type === "image") {
                    const data = r.data as { url: string }[];
                    if (!data || data.length === 0) throw new Error("No image data found");

                    if (data.length === 1) {
                        await sock.sendMessage(
                            m.chat,
                            {
                                image: {
                                    url: data[0].url,
                                },
                            },
                            { quoted: m }
                        );
                    } else {
                        await sendAlbum(
                            sock,
                            m,
                            data.map((img, i) => ({
                                image: { url: img.url },
                                caption: `${i + 1}/${data.length}`,
                            }))
                        );
                    }
                } else if (r.type === "video") {
                    const data = r.data as TwVideo[];
                    if (!data || data.length === 0) throw new Error("No video data found");

                    const vqs = data.filter((item) => item.type === "mp4");
                    let best: TwVideo | null = null;

                    if (vqs.length > 0) {
                        best =
                            vqs.find((v) => v.resolusi === "768p") ||
                            vqs.find((v) => v.resolusi === "640p") ||
                            vqs.find((v) => v.resolusi === "426p") ||
                            vqs[0];
                    }

                    if (best) {
                        await sock.sendMessage(
                            m.chat,
                            {
                                video: { url: best.url },
                                mimetype: "video/mp4",
                            },
                            { quoted: m }
                        );
                    } else {
                        throw new Error("No video URL found");
                    }
                }
                break;
            }

            case "vd": {
                const vu = (await vd(url.url)) as string;
                await sock.sendMessage(
                    m.chat,
                    {
                        video: { url: vu },
                        mimetype: "video/mp4",
                    },
                    { quoted: m }
                );
                break;
            }

            case "mf": {
                const r = (await mf(url.url)) as {
                    download_url: string;
                    filename: string;
                    mime?: string;
                    size?: string | number;
                };

                await sock.sendMessage(
                    m.chat,
                    {
                        document: { url: r.download_url },
                        fileName: r.filename,
                        mimetype: r.mime ? `application/${r.mime}` : "application/octet-stream",
                        caption:
                            `*MediaFire Download*\n\n` +
                            `📄 *Filename:* ${r.filename}\n` +
                            `📦 *Size:* ${r.size}`,
                    },
                    { quoted: m }
                );
                break;
            }

            case "th": {
                const meds = (await th(url.url)) as PinMedia[] | null;

                if (!meds || meds.length === 0) throw new Error("No media found");

                const vids = meds.filter((md) => md.thumbnail && md.thumbnail !== "-");
                const imgs = meds.filter((md) => !md.thumbnail || md.thumbnail === "-");

                if (vids.length > 0) {
                    const vid = vids[0];
                    await sock.sendMessage(
                        m.chat,
                        {
                            video: {
                                url: vid.url,
                            },
                            mimetype: "video/mp4",
                        },
                        { quoted: m }
                    );
                } else if (imgs.length > 0) {
                    if (imgs.length === 1) {
                        await sock.sendMessage(
                            m.chat,
                            {
                                image: {
                                    url: imgs[0].url,
                                },
                            },
                            { quoted: m }
                        );
                    } else {
                        await sendAlbum(
                            sock,
                            m,
                            imgs.map((img, i) => ({
                                image: { url: img.url },
                                caption: `${i + 1}/${imgs.length}`,
                            }))
                        );
                    }
                }
                break;
            }

            case "mg": {
                const r = (await mg(url.url)) as {
                    download_url: string | string[];
                    filename: string;
                    mimetype?: string;
                    filesize?: string | number;
                };

                const durl = Array.isArray(r.download_url) ? r.download_url[0] : r.download_url;

                await sock.sendMessage(
                    m.chat,
                    {
                        document: { url: durl },
                        fileName: r.filename,
                        mimetype: r.mimetype || "application/octet-stream",
                        caption:
                            `*Mega Download*\n\n` +
                            `📄 *Filename:* ${r.filename}\n` +
                            `📦 *Size:* ${r.filesize}`,
                    },
                    { quoted: m }
                );
                break;
            }

            case "sc": {
                const r = (await sc(url.url)) as { url: string; fileName?: string };

                await sock.sendMessage(
                    m.chat,
                    {
                        audio: { url: r.url },
                        mimetype: "audio/mpeg",
                        fileName: r.fileName,
                    },
                    { quoted: m }
                );
                break;
            }

            case "sp": {
                const r = (await sp(url.url)) as { url: string; title?: string; artist?: string };

                await sock.sendMessage(
                    m.chat,
                    {
                        audio: { url: r.url },
                        mimetype: "audio/mpeg",
                        fileName: `${r.title} - ${r.artist}.mp3`,
                    },
                    { quoted: m }
                );
                break;
            }

            case "yt": {
                const r = (await yt(url.url)) as { url: string; title?: string };

                await sock.sendMessage(
                    m.chat,
                    {
                        audio: { url: r.url },
                        mimetype: "audio/mpeg",
                        fileName: `${r.title}.mp3`,
                    },
                    { quoted: m }
                );
                break;
            }

            case "sf": {
                const r = (await sf(url.url)) as {
                    url: string;
                    file_name?: string;
                    mimetype?: string;
                    size?: string | number;
                };

                await sock.sendMessage(
                    m.chat,
                    {
                        document: { url: r.url },
                        fileName: r.file_name,
                        mimetype:
                            r.mimetype === "7ZIP"
                                ? "application/x-7z-compressed"
                                : "application/octet-stream",
                        caption:
                            `*Sfile Download*\n\n` +
                            `📄 *Filename:* ${r.file_name}\n` +
                            `📦 *Size:* ${r.size}`,
                    },
                    { quoted: m }
                );
                break;
            }
        }
    } catch (e) {
        await m.reply(`Error: ${(e as Error).message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["download"];
handler.tags = ["downloader"];
handler.command = /^(download|dl)$/i;

export default handler;
