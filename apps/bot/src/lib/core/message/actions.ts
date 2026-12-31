/**
 * @file React, edit, pin, vote and other message actions
 * @module core/message/actions
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { proto } from "baileys";
import type { AnyMessageContent } from "baileys";
import type { LioraSocket, MessageKey, MessageSendOptions } from "../../../types/index.ts";

/** Message shape needed by the action helpers. */
export interface ActionMessage {
    sock?: LioraSocket;
    chat: string;
    key: MessageKey;
}

type ActionDescriptor<F> = {
    value: F;
    configurable: boolean;
};

export const messageActions = (
    sockOf: (msg: ActionMessage) => LioraSocket | undefined,
    keyOf: (msg: ActionMessage) => MessageKey
) => {
    const socket = (msg: ActionMessage): LioraSocket => {
        const sock = sockOf(msg);
        if (!sock?.sendMessage) throw new Error("Connection not available");
        return sock;
    };
    const send = (msg: ActionMessage, content: AnyMessageContent, options?: MessageSendOptions) =>
        socket(msg).sendMessage(msg.chat, content, options);
    const action = <A extends unknown[], R>(
        fn: (this: ActionMessage, ...args: A) => R
    ): ActionDescriptor<(this: ActionMessage, ...args: A) => R> => ({
        value: fn,
        configurable: true,
    });

    return {
        send: action(function (
            this: ActionMessage,
            content: AnyMessageContent,
            options?: MessageSendOptions
        ) {
            return send(this, content, options);
        }),
        react: action(function (this: ActionMessage, text: string) {
            return send(this, { react: { text, key: keyOf(this) } });
        }),
        edit: action(function (this: ActionMessage, text: string, options?: MessageSendOptions) {
            const key = keyOf(this);
            if (!key.fromMe) throw new Error("Only my own messages can be edited");
            return send(this, { text, edit: key } as AnyMessageContent, options);
        }),
        pin: action(function (this: ActionMessage, seconds: number = 86_400) {
            const { PIN_FOR_ALL } = proto.PinInChat.Type;
            return send(this, {
                pin: keyOf(this),
                type: PIN_FOR_ALL,
                time: seconds,
            } as AnyMessageContent);
        }),
        unpin: action(function (this: ActionMessage) {
            const { UNPIN_FOR_ALL } = proto.PinInChat.Type;
            return send(this, {
                pin: keyOf(this),
                type: UNPIN_FOR_ALL,
            } as AnyMessageContent);
        }),
        keep: action(function (this: ActionMessage, on: boolean = true) {
            const key = keyOf(this);
            return send(this, (on ? { keep: key } : { unkeep: key }) as AnyMessageContent);
        }),
        star: action(function (this: ActionMessage, on: boolean = true) {
            return socket(this).chats?.star(this.chat, keyOf(this), on);
        }),
        read: action(function (this: ActionMessage) {
            return socket(this).readMessages([keyOf(this)]);
        }),
        played: action(function (this: ActionMessage) {
            return socket(this).sendReceipts([keyOf(this)], "played");
        }),
        vote: action(function (this: ActionMessage, selectedOptions: string[]) {
            return send(this, {
                pollVote: { key: keyOf(this), selectedOptions },
            } as AnyMessageContent);
        }),
        rsvp: action(function (
            this: ActionMessage,
            response: "going" | "notGoing" | "maybe",
            extraGuestCount: number = 0
        ) {
            return send(this, {
                eventResponse: { key: keyOf(this), response, extraGuestCount },
            } as AnyMessageContent);
        }),
        addPollOption: action(function (this: ActionMessage, optionName: string) {
            return send(this, {
                addPollOption: { key: keyOf(this), optionName },
            } as AnyMessageContent);
        }),
    };
};
