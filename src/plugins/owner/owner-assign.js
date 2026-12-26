/**
 * @file Business multi-agent chat assignment
 * @module plugins/owner/assign
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { jidOf, required, subcommandPlugin } from "#lib/subcommand.js";

const label = (agent) => `${agent.id}: ${agent.name || "-"}${agent.isMe ? " (this device)" : ""}`;

const commands = [
    {
        names: ["agents"],
        run: async ({ m, sock }) => {
            const agents = await sock.getAgents();
            await m.reply(agents.map(label).join("\n") || "No agents synced yet");
        },
    },
    {
        names: ["who"],
        usage: "[chat]",
        run: async ({ m, sock, value }) => {
            const agent = await sock.getChatAssignment(jidOf(value, m.chat));
            await m.reply(agent ? label(agent) : "Not assigned");
        },
    },
    {
        names: ["to"],
        usage: "<agent id> [chat]",
        run: async ({ m, sock, value }) => {
            const [agent, target = ""] = value.split(/\s+/);
            await sock.assignChat(jidOf(target, m.chat), required(agent, "an agent id"));
            await m.reply("Chat assigned");
        },
    },
    {
        names: ["off"],
        usage: "[chat]",
        run: async ({ m, sock, value }) => {
            await sock.unassignChat(jidOf(value, m.chat));
            await m.reply("Assignment removed");
        },
    },
    {
        names: ["list"],
        usage: "<agent id>",
        run: async ({ m, sock, value }) => {
            const chats = await sock.getAssignedChats(required(value, "an agent id"));
            await m.reply(chats.join("\n") || "No assigned chats");
        },
    },
];

export default subcommandPlugin("Assignment Commands", commands, {
    help: ["assign"],
    tags: ["owner"],
    command: /^assign$/i,
    owner: true,
});
