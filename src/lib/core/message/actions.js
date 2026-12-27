/**
 * @file React, edit, pin, vote and other message actions
 * @module core/message/actions
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { proto } from "baileys";

export const messageActions = (sockOf, keyOf) => {
    const socket = (msg) => {
        const sock = sockOf(msg);
        if (!sock?.sendMessage) throw new Error("Connection not available");
        return sock;
    };
    const send = async (msg, content, options) =>
        socket(msg).sendMessage(msg.chat, content, options);
    const action = (value) => ({ value, configurable: true });

    return {
        send: action(function (content, options) {
            return send(this, content, options);
        }),
        react: action(function (text) {
            return send(this, { react: { text, key: keyOf(this) } });
        }),
        edit: action(async function (text, options) {
            const key = keyOf(this);
            if (!key.fromMe) throw new Error("Only my own messages can be edited");
            return send(this, { text, edit: key }, options);
        }),
        pin: action(function (seconds = 86_400) {
            const { PIN_FOR_ALL } = proto.PinInChat.Type;
            return send(this, { pin: keyOf(this), type: PIN_FOR_ALL, time: seconds });
        }),
        unpin: action(function () {
            const { UNPIN_FOR_ALL } = proto.PinInChat.Type;
            return send(this, { pin: keyOf(this), type: UNPIN_FOR_ALL });
        }),
        keep: action(function (on = true) {
            const key = keyOf(this);
            return send(this, on ? { keep: key } : { unkeep: key });
        }),
        star: action(async function (on = true) {
            return socket(this).chats.star(this.chat, keyOf(this), on);
        }),
        read: action(async function () {
            return socket(this).readMessages([keyOf(this)]);
        }),
        played: action(async function () {
            return socket(this).sendReceipts([keyOf(this)], "played");
        }),
        vote: action(function (selectedOptions) {
            return send(this, { pollVote: { key: keyOf(this), selectedOptions } });
        }),
        rsvp: action(function (response, extraGuestCount = 0) {
            return send(this, {
                eventResponse: { key: keyOf(this), response, extraGuestCount },
            });
        }),
        addPollOption: action(function (optionName) {
            return send(this, { addPollOption: { key: keyOf(this), optionName } });
        }),
    };
};
