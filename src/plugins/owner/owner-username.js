/**
 * @file WhatsApp username commands
 * @module plugins/owner/username
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { jidOf, required, subcommandPlugin } from "#lib/subcommand.js";

const show = (value) => JSON.stringify(value, null, 2) ?? "No result";
const clean = (value) => value.replace(/^@/, "");

const commands = [
    {
        names: ["me"],
        run: async ({ m, sock }) => m.reply(show(await sock.getUsername())),
    },
    {
        names: ["check"],
        usage: "<name>",
        run: async ({ m, sock, value }) => {
            const name = clean(required(value, "a username"));
            await m.reply(show(await sock.checkUsernameAvailability(name)));
        },
    },
    {
        names: ["set"],
        usage: "<name>",
        run: async ({ m, sock, value }) => {
            await sock.setUsername(clean(required(value, "a username")));
            await m.reply("Username set");
        },
    },
    {
        names: ["remove"],
        usage: "confirm",
        run: async ({ m, sock, value }) => {
            if (value !== "confirm") return m.reply("Send username remove confirm");
            await sock.removeUsername();
            await m.reply("Username removed");
        },
    },
    {
        names: ["key"],
        usage: "<digits | ->",
        run: async ({ m, sock, value }) => {
            required(value, "a key, or - to remove it");
            await (value === "-" ? sock.removeUsernameKey() : sock.setUsernameKey(value));
            await m.reply(value === "-" ? "Username key removed" : "Username key set");
        },
    },
    {
        names: ["find"],
        usage: "<name> [key]",
        run: async ({ m, sock, value }) => {
            const [name, key] = value.split(/\s+/);
            required(name, "a username");
            await m.reply(show(await sock.resolveUsername(clean(name), key ? { key } : undefined)));
        },
    },
    {
        names: ["of"],
        usage: "<number|@|reply>",
        run: async ({ m, sock, value }) => {
            const jid = m.mentionedJid[0] || m.quoted?.sender || jidOf(value);
            await m.reply(show(await sock.fetchUsernames(required(jid, "a user"))));
        },
    },
];

export default subcommandPlugin("Username Commands", commands, {
    help: ["username"],
    tags: ["owner"],
    command: /^username$/i,
    owner: true,
});
