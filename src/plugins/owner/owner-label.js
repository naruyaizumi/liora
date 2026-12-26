/**
 * @file Business chat and message labels
 * @module plugins/owner/label
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { jidOf, required, subcommandPlugin } from "#lib/subcommand.js";

const known = (sock, id) =>
    required(sock.store.state.labels().find((l) => l.id === id), "a label id from label list");

const own = (sock) => sock.decodeJid(sock.user.id);

const association =
    (method, done) =>
    async ({ m, sock, value }) => {
        const [id, target = ""] = value.split(/\s+/);
        known(sock, id);
        await sock[method](jidOf(target, m.chat), id);
        await m.reply(done);
    };

const messageAssociation =
    (method, done) =>
    async ({ m, sock, value }) => {
        known(sock, value);
        const q = required(m.quoted, "a replied message");
        await sock[method](m.chat, q.id, value);
        await m.reply(done);
    };

const commands = [
    {
        names: ["list"],
        run: async ({ m, sock }) => {
            const labels = sock.store.state.labels();
            await m.reply(
                labels.map((l) => `${l.id}: ${l.name}`).join("\n") ||
                    "No labels synced yet. They arrive from a WhatsApp Business account"
            );
        },
    },
    {
        names: ["add"],
        usage: "<name> | [color 0-19]",
        run: async ({ m, sock, value }) => {
            const [name, color = "0"] = value.split("|").map((part) => part.trim());
            required(name, "a label name");
            const ids = sock.store.state.labels().map((l) => Number(l.id) || 0);
            const id = String(Math.max(0, ...ids) + 1);
            await sock.addLabel(own(sock), { id, name, color: Number(color) || 0 });
            await m.reply(`Label ${id} created`);
        },
    },
    {
        names: ["delete"],
        usage: "<id>",
        run: async ({ m, sock, value }) => {
            const label = known(sock, value);
            await sock.addLabel(own(sock), { id: label.id, deleted: true });
            await m.reply(`Label ${label.name} deleted`);
        },
    },
    { names: ["chat"], usage: "<id> [chat]", run: association("addChatLabel", "Chat labelled") },
    {
        names: ["unchat"],
        usage: "<id> [chat]",
        run: association("removeChatLabel", "Label removed from chat"),
    },
    {
        names: ["msg"],
        usage: "<id> (reply)",
        run: messageAssociation("addMessageLabel", "Message labelled"),
    },
    {
        names: ["unmsg"],
        usage: "<id> (reply)",
        run: messageAssociation("removeMessageLabel", "Label removed from message"),
    },
    {
        names: ["chats"],
        usage: "<id>",
        run: async ({ m, sock, value }) => {
            const rows = sock.store.state.labelled(known(sock, value).id);
            const lines = rows.map((r) => (r.message ? `${r.chat} (message)` : r.chat));
            await m.reply(lines.join("\n") || "Nothing has this label");
        },
    },
];

export default subcommandPlugin("Label Commands", commands, {
    help: ["label"],
    tags: ["owner"],
    command: /^label$/i,
    owner: true,
});
