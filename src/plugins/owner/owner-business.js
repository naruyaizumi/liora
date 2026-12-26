/**
 * @file WhatsApp Business profile, catalog, orders and quick replies
 * @module plugins/owner/business
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { runJob } from "#lib/converter.js";
import { jidOf, pick, required, subcommandPlugin } from "#lib/subcommand.js";
import { join } from "node:path";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_LIST_CHARS = 4000;
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const FIELDS = {
    description: (v) => ({ description: v }),
    address: (v) => ({ address: v }),
    email: (v) => ({ email: v }),
    web: (v) => ({ websites: v.split(/[\s,]+/) }),
};

const minutes = (value) => {
    const [, hour, minute] = value.match(/^(\d{1,2}):(\d{2})$/) || [];
    if (hour === undefined || Number(hour) > 24 || Number(minute) > 59) {
        throw new Error("Use times like 09:00-17:00");
    }
    return String(Number(hour) * 60 + Number(minute));
};

const dayHours = (entry) => {
    const [day, rule = ""] = entry.split("=");
    if (!DAYS.includes(day)) throw new Error(`Days are ${DAYS.join(" ")}`);
    if (rule === "24h") return { day, mode: "open_24h" };
    if (rule === "appointment") return { day, mode: "appointment_only" };
    const [open, close] = rule.split("-");
    return {
        day,
        mode: "specific_hours",
        openTimeInMinutes: minutes(open || ""),
        closeTimeInMinutes: minutes(close || ""),
    };
};

const withImage = async (m, task) => {
    const q = m.quoted?.media ? m.quoted : m;
    if (q.media?.type !== "imageMessage") throw new Error("Reply to an image");
    await runJob(async (dir) => task({ url: await q.saveTo(join(dir, "image"), MAX_IMAGE_BYTES) }));
};

const listProducts = (products) =>
    products.map((p) => `• ${p.name} (${p.id})\n  ${p.currency} ${p.price}`).join("\n");

const commands = [
    {
        names: ["profile"],
        usage: "[number|@]",
        run: async ({ m, sock, value }) => {
            const jid = m.mentionedJid[0] || jidOf(value, sock.decodeJid(sock.user.id));
            const profile = await sock.getBusinessProfile(jid);
            if (!profile) return m.reply("No business profile");
            await m.reply(
                [
                    `category: ${profile.category || "-"}`,
                    `description: ${profile.description || "-"}`,
                    `address: ${profile.address || "-"}`,
                    `email: ${profile.email || "-"}`,
                    `web: ${profile.website?.join(" ") || "-"}`,
                    `hours: ${profile.business_hours?.business_config?.length ? profile.business_hours.timezone : "-"}`,
                ].join("\n")
            );
        },
    },
    {
        names: ["set"],
        usage: "description|address|email|web <value>",
        run: async ({ m, sock, value }) => {
            const [field, ...rest] = value.split(" ");
            const build = pick(FIELDS, field);
            await sock.updateBussinesProfile(build(required(rest.join(" ").trim(), "a value")));
            await m.reply(`Business ${field} updated`);
        },
    },
    {
        names: ["hours"],
        usage: "<timezone> mon=09:00-17:00 sat=appointment sun=24h",
        run: async ({ m, sock, value }) => {
            const [timezone, ...entries] = value.split(/\s+/);
            if (!timezone?.includes("/") || !entries.length) {
                throw new Error("Example: Asia/Jakarta mon=09:00-17:00");
            }
            await sock.updateBussinesProfile({
                hours: { timezone, days: entries.map(dayHours) },
            });
            await m.reply("Business hours updated");
        },
    },
    {
        names: ["cover"],
        usage: "(reply image)",
        run: async ({ m, sock }) => {
            let id;
            await withImage(m, async (image) => {
                id = await sock.updateCoverPhoto(image);
            });
            await m.reply(`Cover updated, id: ${id}`);
        },
    },
    {
        names: ["delcover"],
        usage: "<id>",
        run: async ({ m, sock, value }) => {
            await sock.removeCoverPhoto(required(value, "the cover id"));
            await m.reply("Cover removed");
        },
    },
    {
        names: ["catalog"],
        usage: "[number]",
        run: async ({ m, sock, value }) => {
            const jid = jidOf(value, sock.decodeJid(sock.user.id));
            const { products } = await sock.getCatalog({ jid, limit: 30 });
            await m.reply(listProducts(products).slice(0, MAX_LIST_CHARS) || "No products");
        },
    },
    {
        names: ["collections"],
        usage: "[number]",
        run: async ({ m, sock, value }) => {
            const jid = jidOf(value, sock.decodeJid(sock.user.id));
            const { collections } = await sock.getCollections(jid, 20);
            const lines = collections.map((c) => `*${c.name}*\n${listProducts(c.products)}`);
            await m.reply(lines.join("\n\n").slice(0, MAX_LIST_CHARS) || "No collections");
        },
    },
    {
        names: ["addproduct"],
        usage: "<name> | <price> | <currency> | <description> (reply image)",
        run: async ({ m, sock, value }) => {
            const [name, price, currency, description = ""] = value
                .split("|")
                .map((part) => part.trim());
            if (!name || !(Number(price) > 0) || !/^[A-Z]{3}$/.test(currency || "")) {
                throw new Error("Example: Coffee | 25000 | IDR | Iced");
            }
            let product;
            await withImage(m, async (image) => {
                product = await sock.productCreate({
                    name,
                    description,
                    price: Number(price),
                    currency,
                    originCountryCode: undefined,
                    images: [image],
                });
            });
            await m.reply(`Product created: ${product.id}. Check the shown price in the app`);
        },
    },
    {
        names: ["delproduct"],
        usage: "<id>",
        run: async ({ m, sock, value }) => {
            const { deleted } = await sock.productDelete([required(value, "a product id")]);
            await m.reply(`Deleted: ${deleted}`);
        },
    },
    {
        names: ["order"],
        usage: "(reply order)",
        run: async ({ m, sock }) => {
            const order = m.quoted?.orderId ? m.quoted : null;
            required(order, "a replied order message");
            const details = await sock.getOrderDetails(
                order.orderId,
                Buffer.from(order.token).toString("base64")
            );
            const lines = details.products.map(
                (p) => `• ${p.quantity} x ${p.name}: ${p.currency} ${p.price}`
            );
            await m.reply(`${lines.join("\n")}\nTotal: ${details.price.total}`);
        },
    },
    {
        names: ["quickreply"],
        usage: "add <shortcut> | <text>  or  del <timestamp>",
        run: async ({ m, sock, value }) => {
            const [action, ...rest] = value.split(" ");
            if (action === "add") {
                const [shortcut, message] = rest.join(" ").split("|").map((part) => part.trim());
                if (!shortcut || !message) throw new Error("Give a shortcut and a text");
                const timestamp = String(Math.floor(Date.now() / 1000));
                await sock.addOrEditQuickReply({ shortcut, message, timestamp });
                return m.reply(`Quick reply saved: ${timestamp}`);
            }
            if (action === "del") {
                await sock.removeQuickReply(required(rest.join(" ").trim(), "the timestamp"));
                return m.reply("Quick reply removed");
            }
            throw new Error("Use add or del");
        },
    },
    {
        names: ["quota"],
        run: async ({ m, sock }) => {
            await m.reply(
                sock.messageCap
                    ? JSON.stringify(sock.messageCap, null, 2)
                    : "WhatsApp has not reported a new-chat quota"
            );
        },
    },
];

export default subcommandPlugin("Business Commands", commands, {
    help: ["biz"],
    tags: ["owner"],
    command: /^(biz|business)$/i,
    owner: true,
});
