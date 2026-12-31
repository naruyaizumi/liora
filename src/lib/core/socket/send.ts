/**
 * @file Outgoing message, status and chat helpers
 * @module core/socket/send
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { isJidGroup } from "baileys";
import type { AnyMessageContent, WAMessage, proto } from "baileys";
import type {
    ContactEntry,
    LioraSocket,
    MessageKey,
    MessageSendOptions,
    MessageStore,
} from "../../../types/index.ts";

const clean = (value: unknown): string =>
    String(value ?? "")
        .replace(/[\r\n;]+/g, " ")
        .trim();

export function vcard({ name, number, org }: ContactEntry): string {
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

export function attachMessaging(sock: LioraSocket, store: MessageStore): void {
    const send = (jid: string, content: AnyMessageContent, options?: MessageSendOptions) =>
        sock.sendMessage(jid, content, options);

    sock.sendPoll = (
        jid: string,
        name: string,
        values: string[],
        {
            count = 1,
            announcement,
            ...options
        }: { count?: number; announcement?: boolean } & MessageSendOptions = {}
    ) =>
        send(
            jid,
            {
                poll: {
                    name,
                    values,
                    selectableCount: count,
                    ...(announcement ? { toAnnouncementGroup: true } : {}),
                },
            } as AnyMessageContent,
            options
        );

    sock.sendEvent = (jid: string, event: proto.EventResponse, options?: MessageSendOptions) =>
        send(jid, { event } as unknown as AnyMessageContent, options);

    sock.sendContacts = (jid: string, contacts: ContactEntry[], options?: MessageSendOptions) =>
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
            } as AnyMessageContent,
            options
        );

    sock.sendLocation = (
        jid: string,
        latitude: number,
        longitude: number,
        { name, address, ...options }: { name?: string; address?: string } & MessageSendOptions = {}
    ) =>
        send(
            jid,
            {
                location: {
                    degreesLatitude: latitude,
                    degreesLongitude: longitude,
                    name,
                    address,
                },
            } as AnyMessageContent,
            options
        );

    sock.sendStatus = (
        content: AnyMessageContent,
        { jids, ...options }: MessageSendOptions & { jids?: string[] } = {}
    ) => {
        const recipients = jids?.length ? jids : store.statusJids();
        if (!recipients.length) throw new Error("No status recipients: no saved contacts yet");
        return send("status@broadcast", content, {
            statusJidList: recipients,
            broadcast: true,
            ...options,
        } as MessageSendOptions);
    };

    sock.sendGroupStatus = (
        jid: string,
        content: AnyMessageContent,
        options?: MessageSendOptions
    ) => send(jid, content, { ...options, groupStatus: true } as MessageSendOptions);

    const lastMessages = (jid: string): WAMessage[] => {
        const list = store.lastMessages(jid);
        if (!list.length) throw new Error("No stored message for this chat yet");
        return list;
    };

    sock.chats = {
        archive: (jid: string, on = true) =>
            sock.chatModify({ archive: on, lastMessages: lastMessages(jid) }, jid),
        read: (jid: string, on = true) =>
            sock.chatModify({ markRead: on, lastMessages: lastMessages(jid) }, jid),
        pin: (jid: string, on = true) => sock.chatModify({ pin: on }, jid),
        mute: (jid: string, ms?: number | null) =>
            sock.chatModify({ mute: ms ? Date.now() + ms : null }, jid),
        clear: (jid: string) =>
            sock.chatModify({ clear: true, lastMessages: lastMessages(jid) }, jid),
        remove: (jid: string) =>
            sock.chatModify({ delete: true, lastMessages: lastMessages(jid) }, jid),
        star: (jid: string, key: MessageKey, on = true) =>
            sock.chatModify(
                {
                    star: {
                        messages: [{ id: key.id as string, fromMe: !!key.fromMe }],
                        star: on,
                    },
                },
                jid
            ),
        deleteForMe: (jid: string, key: MessageKey, timestamp: number) =>
            sock.chatModify(
                {
                    deleteForMe: {
                        key: key as proto.IMessageKey & { remoteJid: string },
                        timestamp: Number(timestamp),
                        deleteMedia: true,
                    },
                },
                jid
            ),
        ephemeral: (jid: string, seconds: number) =>
            isJidGroup(jid)
                ? sock.groupToggleEphemeral(jid, seconds)
                : send(jid, { disappearingMessagesInChat: seconds } as AnyMessageContent),
    };
}
