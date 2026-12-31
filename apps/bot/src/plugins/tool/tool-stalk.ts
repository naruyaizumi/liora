/**
 * @file Universal stalker for WhatsApp, TikTok, and social media profiles
 * @module plugins/tool/stalk
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import type { GroupMetadata, NewsletterMetadata } from "baileys";
import type { LioraSocket, PluginHandler, SerializedMessage } from "../../types/index.ts";

type InfoButton =
    | { type: "cta_copy"; text: string; code: string }
    | { type: "cta_url"; text: string; url: string };

interface InfoContent {
    image?: string | null;
    text: string;
    title: string;
    footer?: string;
    buttons: InfoButton[];
    mentions?: string[];
}

interface ChatData {
    id: string;
    metadata?: GroupMetadata;
    subject?: string;
    isChats?: boolean;
    lastSync?: number;
    [key: string]: unknown;
}

interface ChannelThreadMetadata {
    name?: { text?: string; id?: string };
    description?: { text?: string; id?: string };
    handle?: string;
    subscribers_count?: string | number;
    verification?: string;
    settings?: { reaction_codes?: { value?: string } };
    invite?: string;
    preview?: { direct_path?: string; type?: string };
    creation_time?: string;
}

interface TikTokData {
    username?: string;
    name?: string;
    id?: string | number;
    region?: string;
    verified?: boolean;
    private?: boolean;
    seller?: boolean;
    organization?: boolean;
    create_time?: string;
    bio?: string;
    stats?: {
        followers?: number | string;
        following?: number | string;
        likes?: number | string;
        videos?: number | string;
        friend?: number | string;
    };
    recent_view?: number | string;
    new_followers?: number | string;
    story?: unknown;
    avatar?: string;
    link?: string;
}

interface BusinessHoursEntry {
    day_of_week: string;
    mode: string;
    open_time?: number;
    close_time?: number;
}

const sendInfo = (
    sock: LioraSocket,
    m: SerializedMessage,
    { image, text, title, footer, buttons, mentions }: InfoContent
) =>
    sock.sendMessage(m.chat, {
        interactive: {
            header: image ? { image: { url: image } } : { title },
            body: image ? `*${title}*\n\n${text}` : text,
            footer,
            nativeFlow: { buttons },
        },
        ...(mentions?.length && { mentions }),
    });

const handler: PluginHandler = async (m, { sock, text, args, usedPrefix, command }) => {
    try {
        const f = args[0]?.toLowerCase();

        const inp =
            m.mentionedJid?.[0] ||
            m.quoted?.sender ||
            (text && /^\d+$/.test(text) ? text + "@s.whatsapp.net" : null);

        if (f !== "-g" && f !== "-c" && f !== "-tt" && !inp) {
            await m.reply(
                `*Universal Stalker*\n\n` +
                    `*WhatsApp:*\n` +
                    `│ • ${usedPrefix + command} 628123456789\n` +
                    `│ • ${usedPrefix + command} @mention\n` +
                    `│ • ${usedPrefix + command} (reply to message)\n` +
                    `│ • ${usedPrefix + command} -g (current group)\n` +
                    `│ • ${usedPrefix + command} -g <invite_link>\n` +
                    `│ • ${usedPrefix + command} -c <channel_link>\n\n` +
                    `*TikTok:*\n` +
                    `│ • ${usedPrefix + command} -tt <username>`
            );
            return;
        }

        await global.loading(m, sock);

        if (f === "-g") {
            await grpinfo(m, sock, args.slice(1).join(" "));
            return;
        }

        if (f === "-c") {
            await chinfo(m, sock, args.slice(1).join(" "));
            return;
        }

        if (f === "-tt") {
            const username = args.slice(1).join(" ").trim();
            if (!username) {
                await m.reply(
                    `Please provide a TikTok username.\n\nExample: ${usedPrefix + command} -tt naruyaizumi`
                );
                return;
            }
            await tiktokStalk(m, sock, username);
            return;
        }

        await usrinfo(m, sock, inp!);

        async function usrinfo(
            m: SerializedMessage,
            sock: LioraSocket,
            inp: string
        ): Promise<void> {
            const lid = inp.endsWith("@lid")
                ? inp
                : await sock.signalRepository.lidMapping.getLIDForPN(inp);

            if (!lid) {
                await m.reply("Cannot resolve LID for this user.");
                return;
            }

            const jid = await sock.signalRepository.lidMapping.getPNForLID(lid);
            if (!jid) {
                await m.reply("Cannot resolve JID for this user.");
                return;
            }

            const [ex] = (await sock.onWhatsApp(jid))!;
            if (!ex?.exists) {
                await m.reply("This number is not registered on WhatsApp.");
                return;
            }

            const pp =
                (await sock.profilePictureUrl(jid, "image").catch(() => null)) ||
                "https://qu.ax/jVZhH.jpg";

            const stsRes = await sock.fetchStatus(jid).catch(() => null);
            const sts = stsRes?.[0]?.status as { status?: string; setAt?: number } | undefined;
            const bio = sts?.status?.trim() || null;
            const setAt = sts?.setAt ? new Date(sts.setAt) : null;

            const bis = await sock.getBusinessProfile(jid).catch(() => null);
            const isBiz = bis && (bis.description || bis.category);

            const decodedJid = sock.decodeJid?.(jid) || jid.replace(/:0$/, "");

            let cap = isBiz ? "*WhatsApp Business Profile*\n\n" : "*WhatsApp User Profile*\n\n";

            cap += `┌─ 「 *USER INFO* 」\n`;
            cap += `│ ◈ *User:* @${lid.split("@")[0]}\n`;
            cap += `│ ◈ *LID:* \`${lid}\`\n`;
            cap += `│ ◈ *JID:* \`${decodedJid}\`\n`;

            if (bio) {
                cap += `│ ◈ *Status:* ${bio}\n`;
                if (setAt) cap += `│ ◈ *Updated:* ${fmttime(setAt)}\n`;
            } else {
                cap += `│ ◈ *Status:* _Not set_\n`;
            }
            cap += `└────────────\n`;

            if (isBiz && bis) {
                cap += `\n┌─ 「 *BUSINESS INFO* 」\n`;

                if (bis.description) {
                    cap += `│ ◈ *Description:* ${bis.description}\n`;
                }

                if (bis.category) {
                    const cat = Array.isArray(bis.category)
                        ? bis.category.join(", ")
                        : bis.category;
                    cap += `│ ◈ *Category:* ${cat}\n`;
                }

                if (bis.email) {
                    cap += `│ ◈ *Email:* ${bis.email}\n`;
                }

                if (bis.website?.length) {
                    cap += `│ ◈ *Website:*\n`;
                    bis.website.forEach((url) => {
                        cap += `│   • ${url}\n`;
                    });
                }

                if (bis.address) {
                    cap += `│ ◈ *Address:* ${bis.address}\n`;
                }

                cap += `└────────────\n`;

                if (bis.business_hours?.business_config?.length) {
                    cap += `\n┌─ 「 *BUSINESS HOURS* 」\n`;
                    cap += `│ ◈ *Timezone:* ${bis.business_hours.timezone || "UTC"}\n`;
                    cap += `│\n`;
                    cap += fmtbizhours(bis.business_hours.business_config);
                    cap += `└────────────\n`;
                }
            }

            // Buttons for user stalk
            const btns: InfoButton[] = [
                { type: "cta_copy", text: "Copy LID", code: lid },
                { type: "cta_copy", text: "Copy JID", code: decodedJid },
            ];

            await sendInfo(sock, m, {
                image: pp,
                text: cap.trim(),
                title: isBiz ? "Business Profile" : "User Profile",
                footer: "WhatsApp Profile Info",
                buttons: btns,
                mentions: [lid],
            });
        }

        async function grpinfo(
            m: SerializedMessage,
            sock: LioraSocket,
            arg: string
        ): Promise<void> {
            const chatSock = sock as unknown as {
                getChat(jid: string): Promise<ChatData | undefined>;
                setChat(jid: string, data: ChatData): Promise<unknown>;
            };

            let meta: GroupMetadata | undefined;
            let gid: string;
            let invLink: string | null = null;

            if (arg) {
                let invCode: string | null = null;

                // Try to parse as a full URL first
                try {
                    const url = new URL(arg);
                    if (url.hostname === "chat.whatsapp.com") {
                        // Expect the invite code as the first non-empty path segment
                        const segments = url.pathname.split("/").filter(Boolean);
                        if (segments.length > 0 && /^[A-Za-z0-9]+$/.test(segments[0])) {
                            invCode = segments[0];
                        }
                    }
                } catch {
                    // Not a valid URL; fall through and treat arg as a possible raw invite code
                }

                // If not a valid URL-based invite, check if arg itself is a plausible invite code
                if (!invCode && /^[A-Za-z0-9]+$/.test(arg)) {
                    invCode = arg;
                }

                if (invCode) {
                    invLink = `https://chat.whatsapp.com/${invCode}`;
                    try {
                        meta = await sock.groupGetInviteInfo(invCode);
                        gid = meta.id;
                    } catch (e) {
                        await m.reply(`Failed to fetch group info: ${(e as Error).message}`);
                        return;
                    }
                } else {
                    // As a final check, see if the argument is a URL pointing to chat.whatsapp.com
                    try {
                        const fallbackUrl = new URL(arg);
                        if (fallbackUrl.hostname === "chat.whatsapp.com") {
                            // User attempted to provide a WhatsApp invite link but it is malformed
                            await m.reply("Invalid group invite link.");
                            return;
                        }
                    } catch {
                        // Not a valid URL; do not treat it as a WhatsApp invite link
                    }
                }
            }

            if (!meta) {
                if (!m.isGroup) {
                    await m.reply("This command must be used in a group or with an invite link.");
                    return;
                }

                gid = m.chat;

                try {
                    const chatData = await chatSock.getChat(gid);
                    if (chatData?.metadata?.participants?.length) {
                        meta = chatData.metadata;
                    }
                } catch {
                    // Silent fail
                }

                if (!meta) {
                    try {
                        meta = await sock.groupMetadata(gid);

                        try {
                            const chatData = (await chatSock.getChat(gid)) || { id: gid };
                            chatData.metadata = meta;
                            chatData.subject = meta.subject;
                            chatData.isChats = true;
                            chatData.lastSync = Date.now();
                            await chatSock.setChat(gid, chatData);
                        } catch {
                            // Silent fail
                        }
                    } catch (e) {
                        await m.reply(`Failed to fetch group info: ${(e as Error).message}`);
                        return;
                    }
                }
            }

            const gmeta = meta as GroupMetadata;
            const mem = gmeta.participants || [];
            const adm = mem.filter((p) => p.admin);
            const own =
                gmeta.subjectOwner ||
                adm.find((p) => p.admin === "superadmin")?.id ||
                gid!.split("-")[0] + "@s.whatsapp.net";

            const admList =
                adm.length > 0
                    ? adm
                          .map((v, i) => `│ ${i + 1}. @${(v.id || v.phoneNumber)!.split("@")[0]}`)
                          .join("\n")
                    : "│ _No administrators_";

            const ephTime =
                (
                    {
                        86400: "24 hours",
                        604800: "7 days",
                        2592000: "30 days",
                        7776000: "90 days",
                    } as Record<number, string>
                )[gmeta.ephemeralDuration as number] || "Disabled";

            const desc = gmeta.desc || "_No description_";

            let pp: string | null = null;
            try {
                pp = (await sock.profilePictureUrl(gid!, "image")) ?? null;
            } catch {
                // Silent fail
            }

            const men = [...new Set([...adm.map((v) => v.id || v.phoneNumber), own])] as string[];

            const fmtval = (val: unknown): unknown => {
                if (
                    !val ||
                    val === "undefined" ||
                    val === "null" ||
                    val === "None" ||
                    val === "Unknown" ||
                    val === ""
                ) {
                    return "_Not available_";
                }
                return val;
            };

            const cap = `
*Group Information*

┌─ 「 *GROUP INFO* 」
│ ◈ *ID:* \`${fmtval(gmeta.id)}\`
│ ◈ *Mode:* ${fmtval(gmeta.addressingMode)}
│ ◈ *Name:* ${fmtval(gmeta.subject)}
│ ◈ *Owner:* ${gmeta.subjectOwner ? `@${gmeta.subjectOwner.split("@")[0]}` : "_Not available_"}
│ ◈ *Updated:* ${gmeta.subjectTime ? fmttime(new Date(gmeta.subjectTime * 1000)) : "_Not available_"}
│ ◈ *Members:* ${fmtval(gmeta.size || mem.length)}
│ ◈ *Created:* ${gmeta.creation ? fmttime(new Date(gmeta.creation * 1000)) : "_Not available_"}
│ ◈ *Parent:* ${fmtval(gmeta.linkedParent)}
└────────────

┌─ 「 *ADMINISTRATORS* 」
${admList}
└────────────

┌─ 「 *DESCRIPTION* 」
│ ${desc.split("\n").join("\n│ ")}
└────────────

┌─ 「 *GROUP SETTINGS* 」
│ ◈ *Restrict:* ${gmeta.restrict ? "Enabled" : "Disabled"}
│ ◈ *Announce:* ${gmeta.announce ? "Only admins" : "All members"}
│ ◈ *Community:* ${gmeta.isCommunity ? "Yes" : "No"}
│ ◈ *Community Announce:* ${gmeta.isCommunityAnnounce ? "Enabled" : "Disabled"}
│ ◈ *Join Approval:* ${gmeta.joinApprovalMode ? "Required" : "Not required"}
│ ◈ *Member Add:* ${gmeta.memberAddMode ? "Admins only" : "All admins"}
│ ◈ *Ephemeral:* ${ephTime}
└────────────
`.trim();

            // Buttons for group stalk
            const btns: InfoButton[] = [{ type: "cta_copy", text: "Copy Group ID", code: gid! }];

            if (invLink) {
                btns.push({ type: "cta_url", text: "Open Invite Link", url: invLink });
            }

            await sendInfo(sock, m, {
                image: pp,
                text: cap,
                title: "Group Information",
                footer: "WhatsApp Group Info",
                buttons: btns,
                mentions: men,
            });
        }

        async function chinfo(m: SerializedMessage, sock: LioraSocket, arg: string): Promise<void> {
            if (!arg || !arg.includes("whatsapp.com/channel/")) {
                await m.reply("Please provide a valid WhatsApp channel invite link.");
                return;
            }

            const match = arg.match(/channel\/([A-Za-z0-9]+)/);
            if (!match) {
                await m.reply("Invalid channel invite link.");
                return;
            }

            const invCode = match[1];
            const invLink = `https://whatsapp.com/channel/${invCode}`;

            let meta: NewsletterMetadata | null;
            try {
                meta = await sock.newsletterMetadata("invite", invCode);
            } catch (e) {
                await m.reply(`Failed to fetch channel info: ${(e as Error).message}`);
                return;
            }

            const metaData = meta as NewsletterMetadata & {
                state?: { type?: string };
                thread_metadata?: ChannelThreadMetadata;
            };
            const cid = metaData.id;
            const stt = metaData.state?.type || "UNKNOWN";
            const trd = metaData.thread_metadata || {};
            const nam = trd.name?.text || "_Not set_";
            const desc = trd.description?.text || "_No description_";
            const hdl = trd.handle || "_Not set_";
            const sub = trd.subscribers_count || "0";
            const ver = trd.verification || "UNVERIFIED";
            const rct = trd.settings?.reaction_codes?.value || "UNKNOWN";
            const inv = trd.invite || invCode;

            const fmtval = (val: unknown): unknown => {
                if (
                    !val ||
                    val === "undefined" ||
                    val === "null" ||
                    val === "None" ||
                    val === "Unknown" ||
                    val === ""
                ) {
                    return "_Not available_";
                }
                return val;
            };

            const fmtsub = (count: string | number): string => {
                const num = parseInt(String(count)) || 0;
                if (num >= 1000000) {
                    return (num / 1000000).toFixed(1) + "M";
                } else if (num >= 1000) {
                    return (num / 1000).toFixed(1) + "K";
                }
                return num.toString();
            };

            let pp: string | null = null;
            if (trd.preview?.direct_path) {
                pp = `https://mmg.whatsapp.net${trd.preview.direct_path}`;
            }

            const crDate =
                trd.creation_time && !isNaN(parseInt(trd.creation_time))
                    ? fmttime(new Date(parseInt(trd.creation_time) * 1000))
                    : "_Not available_";

            const cap = `
*Channel Information*

┌─ 「 *CHANNEL INFO* 」
│ ◈ *ID:* \`${fmtval(cid)}\`
│ ◈ *Status:* ${fmtval(stt)}
│ ◈ *Name:* ${fmtval(nam)}
│ ◈ *Handle:* ${fmtval(hdl)}
│ ◈ *Invite:* \`${fmtval(inv)}\`
│ ◈ *Subscribers:* ${fmtsub(sub)}
│ ◈ *Verification:* ${fmtval(ver)}
│ ◈ *Created:* ${crDate}
│ ◈ *Picture:* ${trd.preview?.direct_path ? "Available" : "Not available"}
└────────────

┌─ 「 *DESCRIPTION* 」
│ ${desc.split("\n").join("\n│ ")}
└────────────

┌─ 「 *METADATA* 」
│ ◈ *Description ID:* \`${fmtval(trd.description?.id)}\`
│ ◈ *Name ID:* \`${fmtval(trd.name?.id)}\`
│ ◈ *Preview Type:* ${fmtval(trd.preview?.type)}
└────────────

┌─ 「 *SETTINGS* 」
│ ◈ *Reactions:* ${fmtval(rct)}
└────────────
`.trim();

            // Buttons for channel stalk
            const btns: InfoButton[] = [
                { type: "cta_copy", text: "Copy Channel ID", code: cid },
                { type: "cta_url", text: "Open Channel Link", url: invLink },
            ];

            await sendInfo(sock, m, {
                image: pp,
                text: cap,
                title: "Channel Information",
                footer: "WhatsApp Channel Info",
                buttons: btns,
            });
        }

        async function tiktokStalk(
            m: SerializedMessage,
            sock: LioraSocket,
            username: string
        ): Promise<void> {
            const cleanUsername = username.replace(/^@/, "");

            let data: TikTokData;
            try {
                const res = await fetch(
                    `https://api-faa.my.id/faa/tiktokstalk?username=${encodeURIComponent(cleanUsername)}`
                );

                if (!res.ok) {
                    throw new Error(`API returned ${res.status}: ${res.statusText}`);
                }

                const json = (await res.json()) as { status?: boolean; result?: TikTokData };

                if (!json.status || !json.result) {
                    throw new Error("Invalid API response");
                }

                data = json.result;
            } catch (e) {
                await m.reply(`Failed to fetch TikTok profile: ${(e as Error).message}`);
                return;
            }

            const fmtNum = (num: number | string): string => {
                const n = parseInt(String(num)) || 0;
                if (n >= 1000000000) return (n / 1000000000).toFixed(1) + "B";
                if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
                if (n >= 1000) return (n / 1000).toFixed(1) + "K";
                return n.toString();
            };

            const fmtDate = (timestamp: string | undefined): string => {
                if (!timestamp) return "_Not available_";
                const date = new Date(parseInt(timestamp) * 1000);
                if (isNaN(date.getTime())) return "_Invalid date_";

                return new Intl.DateTimeFormat("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    timeZone: "UTC",
                }).format(date);
            };

            const cap = `
*TikTok Profile Information*

┌─ 「 *PROFILE INFO* 」
│ ◈ *Username:* @${data.username || cleanUsername}
│ ◈ *Name:* ${data.name || "_Not set_"}
│ ◈ *ID:* \`${data.id || "_Not available_"}\`
│ ◈ *Region:* ${data.region?.toUpperCase() || "_Not set_"}
│ ◈ *Verified:* ${data.verified ? "Yes" : "No"}
│ ◈ *Private:* ${data.private ? "Yes" : "Public"}
│ ◈ *Seller:* ${data.seller ? "Yes" : "No"}
│ ◈ *Organization:* ${data.organization ? "Yes" : "Personal"}
│ ◈ *Created:* ${fmtDate(data.create_time)}
└────────────

┌─ 「 *BIO* 」
│ ${data.bio ? data.bio.split("\n").join("\n│ ") : "_No bio_"}
└────────────

┌─ 「 *STATISTICS* 」
│ ◈ *Followers:* ${fmtNum(data.stats?.followers || 0)}
│ ◈ *Following:* ${fmtNum(data.stats?.following || 0)}
│ ◈ *Likes:* ${fmtNum(data.stats?.likes || 0)}
│ ◈ *Videos:* ${fmtNum(data.stats?.videos || 0)}
│ ◈ *Friends:* ${fmtNum(data.stats?.friend || 0)}
└────────────

┌─ 「 *ENGAGEMENT* 」
│ ◈ *Recent Views:* ${fmtNum(data.recent_view || 0)}
│ ◈ *New Followers:* ${fmtNum(data.new_followers || 0)}
│ ◈ *Story:* ${data.story ? "Available" : "None"}
└────────────
`.trim();

            const profLink = data.link || `https://www.tiktok.com/@${cleanUsername}`;

            // Buttons for TikTok stalk
            const btns: InfoButton[] = [{ type: "cta_url", text: "Open Profile", url: profLink }];

            await sendInfo(sock, m, {
                image: data.avatar,
                text: cap,
                title: "TikTok Profile",
                footer: "TikTok Profile Info",
                buttons: btns,
            });
        }

        function fmttime(d: unknown): string {
            if (!(d instanceof Date) || isNaN(d.getTime())) {
                return "_Invalid date_";
            }

            return (
                new Intl.DateTimeFormat("en-US", {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                    timeZone: "Asia/Jakarta",
                }).format(d) + " WIB"
            );
        }

        function fmtbizhours(cfg: unknown): string {
            if (!Array.isArray(cfg) || cfg.length === 0) {
                return "│ ◈ _No business hours configured_\n";
            }

            const dayOrd = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
            const dayMap: Record<string, string> = {
                sun: "Sunday",
                mon: "Monday",
                tue: "Tuesday",
                wed: "Wednesday",
                thu: "Thursday",
                fri: "Friday",
                sat: "Saturday",
            };

            const cfgMap: Record<string, BusinessHoursEntry> = {};
            cfg.forEach((c: BusinessHoursEntry) => {
                cfgMap[c.day_of_week] = c;
            });

            let res = "";
            dayOrd.forEach((day) => {
                const dayNam = dayMap[day];
                const c = cfgMap[day];

                if (c) {
                    if (c.mode === "open_24h") {
                        res += `│ ◈ *${dayNam}:* Open 24 Hours\n`;
                    } else if (c.mode === "specific_hours") {
                        const opn = mintotime(c.open_time);
                        const cls = mintotime(c.close_time);
                        res += `│ ◈ *${dayNam}:* ${opn} - ${cls}\n`;
                    } else {
                        res += `│ ◈ *${dayNam}:* _Closed_\n`;
                    }
                } else {
                    res += `│ ◈ *${dayNam}:* _Closed_\n`;
                }
            });

            return res;
        }

        function mintotime(min: string | number | undefined): string {
            const m = typeof min === "string" ? parseInt(min, 10) : Number(min);

            if (isNaN(m) || m < 0) {
                return "00:00";
            }

            const h = Math.floor(m / 60);
            const n = m % 60;
            return `${String(h).padStart(2, "0")}:${String(n).padStart(2, "0")}`;
        }
    } catch (e) {
        global.logger.error(e);
        await m.reply(`Error: ${(e as Error).message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["stalk"];
handler.tags = ["tools"];
handler.command = /^(stalk)$/i;

export default handler;
