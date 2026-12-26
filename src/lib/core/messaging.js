/**
 * @file Outgoing message, status and chat helpers on the socket
 * @module core/messaging
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { isJidGroup } from "baileys";

const clean = (value) =>
    String(value ?? "")
        .replace(/[\r\n;]+/g, " ")
        .trim();

export function vcard({ name, number, org }) {
    const digits = String(number).replace(/[^0-9]/g, "");
    return [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `FN:${clean(name)}`,
        ...(org ? [`ORG:${clean(org)};`] : []),
        `TEL;type=CELL;type=VOICE;waid=${digits}:+${digits}`,
        "END:VCARD",
    ].join("\n");
}

export function attachMessaging(sock, store) {
    const send = (jid, content, options) => sock.sendMessage(jid, content, options);

    sock.sendPoll = (jid, name, values, { count = 1, announcement, ...options } = {}) =>
        send(
            jid,
            {
                poll: {
                    name,
                    values,
                    selectableCount: count,
                    ...(announcement ? { toAnnouncementGroup: true } : {}),
                },
            },
            options
        );

    sock.sendEvent = (jid, event, options) => send(jid, { event }, options);

    sock.sendContacts = (jid, contacts, options) =>
        send(
            jid,
            {
                contacts: {
                    displayName:
                        contacts.length === 1
                            ? clean(contacts[0].name)
                            : `${contacts.length} contacts`,
                    contacts: contacts.map((contact) => ({ vcard: vcard(contact) })),
                },
            },
            options
        );

    sock.sendLocation = (jid, latitude, longitude, { name, address, ...options } = {}) =>
        send(
            jid,
            { location: { degreesLatitude: latitude, degreesLongitude: longitude, name, address } },
            options
        );

    sock.sendStatus = (content, { jids, ...options } = {}) => {
        const recipients = jids?.length ? jids : store.statusJids();
        if (!recipients.length) throw new Error("No status recipients: no saved contacts yet");
        return send("status@broadcast", content, {
            statusJidList: recipients,
            broadcast: true,
            ...options,
        });
    };

    sock.sendGroupStatus = (jid, content, options) =>
        send(jid, content, { ...options, groupStatus: true });

    const lastMessages = (jid) => {
        const list = store.lastMessages(jid);
        if (!list.length) throw new Error("No stored message for this chat yet");
        return list;
    };

    sock.chats = {
        archive: (jid, on = true) =>
            sock.chatModify({ archive: on, lastMessages: lastMessages(jid) }, jid),
        read: (jid, on = true) =>
            sock.chatModify({ markRead: on, lastMessages: lastMessages(jid) }, jid),
        pin: (jid, on = true) => sock.chatModify({ pin: on }, jid),
        mute: (jid, ms) => sock.chatModify({ mute: ms ? Date.now() + ms : null }, jid),
        clear: (jid) => sock.chatModify({ clear: true, lastMessages: lastMessages(jid) }, jid),
        remove: (jid) => sock.chatModify({ delete: true, lastMessages: lastMessages(jid) }, jid),
        star: (jid, key, on = true) =>
            sock.chatModify(
                { star: { messages: [{ id: key.id, fromMe: !!key.fromMe }], star: on } },
                jid
            ),
        deleteForMe: (jid, key, timestamp) =>
            sock.chatModify(
                { deleteForMe: { key, timestamp: Number(timestamp), deleteMedia: true } },
                jid
            ),
        ephemeral: (jid, seconds) =>
            isJidGroup(jid)
                ? sock.groupToggleEphemeral(jid, seconds)
                : send(jid, { disappearingMessagesInChat: seconds }),
    };
}
