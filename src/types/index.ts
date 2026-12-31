/**
 * Shared type definitions for Liora.
 * Explicit types for public interfaces; avoids unnecessary abstraction.
 * Dynamic enrichment data is typed as `unknown` and narrowed at use sites.
 */

import type { EventEmitter } from "node:events";
import type {
    AnyMessageContent,
    BaileysEventMap,
    GroupMetadata,
    GroupParticipant,
    WAMessage,
    WASocket,
    proto,
} from "baileys";

/** A WhatsApp message key. */
export type MessageKey = proto.IMessageKey;

/** Baileys message content type. */
type MessageContent = proto.IMessage[keyof proto.IMessage];

/** Quoted message reference created by createQuotedMessage. */
export interface QuotedMessage {
    id: string | null;
    sender: string;
    fromMe: boolean;
    chat: string;
    mtype: string;
    text: string;
    name: string;
    mentionedJid: string[];
    isBaileys: boolean;
    mediaType: string | null;
    mediaMessage: proto.IMessage | null;
    vM: WAMessage;
    media: unknown;
    download: () => Promise<Buffer>;
    saveTo: (file: string, maxBytes?: number) => Promise<string>;
    reply: (text: string, chatId?: string, options?: MessageSendOptions) => Promise<unknown>;
    copy: () => SerializedMessage;
    forward: (jid: string, force?: boolean, options?: MessageSendOptions) => Promise<unknown>;
    delete: () => Promise<unknown>;
    send: (content: AnyMessageContent, options?: MessageSendOptions) => Promise<unknown>;
    react: (text: string) => Promise<unknown>;
    edit: (text: string, options?: MessageSendOptions) => Promise<unknown>;
    pin: (seconds?: number) => Promise<unknown>;
    unpin: () => Promise<unknown>;
    keep: (on?: boolean) => Promise<unknown>;
    star: (on?: boolean) => Promise<unknown>;
    read: () => Promise<unknown>;
    played: () => Promise<unknown>;
    vote: (selectedOptions: string[]) => Promise<unknown>;
    rsvp: (response: "going" | "notGoing" | "maybe", extraGuestCount?: number) => Promise<unknown>;
    addPollOption: (optionName: string) => Promise<unknown>;
    [key: string]: unknown;
}

/** Options accepted by message send/reply/forward helpers. */
export interface MessageSendOptions {
    quoted?: WAMessage;
    [key: string]: unknown;
}

/**
 * Serialized message — a Baileys WAMessage enriched at runtime by
 * serialize() (prototype.ts) via prototype getters and by smsg() (wrap.ts).
 */
export interface SerializedMessage extends WAMessage {
    sock: LioraSocket | undefined;
    id: string | null;
    isBaileys: boolean;
    chat: string;
    isChannel: boolean;
    isGroup: boolean;
    sender: string;
    fromMe: boolean;
    mtype: string;
    msg: MessageContent | null;
    mediaMessage: proto.IMessage | null;
    mediaType: string | null;
    quoted: QuotedMessage | null;
    text: string;
    prefix?: string;
    command?: string;
    plugin?: string;
    mentionedJid: string[];
    name: string;
    download: () => Promise<Buffer>;
    media: unknown;
    saveTo: (file: string, maxBytes?: number) => Promise<string>;
    reply: (text: string, chatId?: string, options?: MessageSendOptions) => Promise<unknown>;
    copy: () => SerializedMessage;
    forward: (jid: string, force?: boolean, options?: MessageSendOptions) => Promise<unknown>;
    getQuotedObj: () => SerializedMessage | null;
    getQuotedMessage: (() => SerializedMessage | null) | null;
    delete: () => Promise<unknown>;
    send: (content: AnyMessageContent, options?: MessageSendOptions) => Promise<unknown>;
    react: (text: string) => Promise<unknown>;
    edit: (text: string, options?: MessageSendOptions) => Promise<unknown>;
    pin: (seconds?: number) => Promise<unknown>;
    unpin: () => Promise<unknown>;
    keep: (on?: boolean) => Promise<unknown>;
    star: (on?: boolean) => Promise<unknown>;
    read: () => Promise<unknown>;
    played: () => Promise<unknown>;
    vote: (selectedOptions: string[]) => Promise<unknown>;
    rsvp: (response: "going" | "notGoing" | "maybe", extraGuestCount?: number) => Promise<unknown>;
    addPollOption: (optionName: string) => Promise<unknown>;
}

/** Persistent key-value cache namespace returned by store.state.cache(). */
export interface StateCache {
    get: (key: string) => Promise<unknown>;
    set: (key: string, value: unknown) => Promise<void>;
    del: (key: string) => Promise<void>;
    flushAll: () => Promise<void>;
}

/** Label record stored via state.saveLabel(). */
export interface LabelRecord {
    id: string;
    name?: string;
    color?: number | null;
    deleted?: boolean;
}

/** Persistent state tables (openState in core/store/records.ts). */
export interface StoreState {
    tombstone: (id: string | null) => void;
    isDeleted: (id: string | null) => boolean;
    claim: (chat: string, id: string | null) => boolean;
    getSetting: (scope: string, name: string) => string | undefined;
    setSetting: (scope: string, name: string, value: unknown) => void;
    putAddon: (
        chat: string | null,
        id: string | null,
        kind: string,
        actor: string | null,
        value: unknown,
        ts?: number | null
    ) => void;
    addonsOf: (chat: string, id: string) => unknown[];
    saveLabel: (label: LabelRecord) => void;
    linkLabel: (ref: { labelId: string; chatId: string; messageId?: string }, add: boolean) => void;
    labels: () => LabelRecord[];
    labelled: (labelId: string) => { chat: string; message: string }[];
    cache: (ns: string, ttlSec: number) => StateCache;
    prune: (retentionDays: number) => void;
}

/** Row shapes returned by the store's SQLite queries. */
export interface MessageRow {
    chat: string;
    id: string;
    from_me: number;
    participant?: string | null;
    alt?: string | null;
    ts: number;
    data: Uint8Array;
}

export interface ContactRow {
    jid: string;
    lid?: string | null;
    pn?: string | null;
    name?: string | null;
    notify?: string | null;
    username?: string | null;
}

export interface ChatRow {
    jid: string;
    name?: string | null;
    archived?: number | null;
    pinned?: number | null;
    mute_until?: number | null;
    unread?: number | null;
    locked?: number | null;
}

/** Message store database interface (openStore in core/store/database.ts). */
export interface MessageStore {
    state: StoreState;
    bind: (ev: unknown) => void;
    onRemoved: (listener: (chats: string[], id: string) => void) => void;
    getMessage: (
        key: MessageKey,
        lidMapping?: {
            getPNForLID: (lid: string) => Promise<string | null>;
            getLIDForPN: (pn: string) => Promise<string | null>;
        }
    ) => Promise<proto.IMessage | undefined>;
    find: (chat: string, id: string | null) => WAMessage | undefined;
    contact: (jid: string) => ContactRow | undefined;
    nameOf: (jid: string) => string | undefined;
    statusJids: (limit?: number) => string[];
    chat: (jid: string) => ChatRow | undefined;
    recent: (chat: string, limit?: number) => WAMessage[];
    lastMessages: (chat: string) => WAMessage[];
    remember: (chat: string, id: string | null, message: proto.IMessage) => void;
    prune: () => void;
    close: () => void;
}

/** Contact entry for sendContacts. */
export interface ContactEntry {
    name: string;
    number: string | number;
    org?: string;
}

/** Chat modification helpers attached to sock.chats (send.ts). */
interface ChatsHelpers {
    archive: (jid: string, on?: boolean) => Promise<unknown>;
    read: (jid: string, on?: boolean) => Promise<unknown>;
    pin: (jid: string, on?: boolean) => Promise<unknown>;
    mute: (jid: string, ms?: number | null) => Promise<unknown>;
    clear: (jid: string) => Promise<unknown>;
    remove: (jid: string) => Promise<unknown>;
    star: (jid: string, key: MessageKey, on?: boolean) => Promise<unknown>;
    deleteForMe: (jid: string, key: MessageKey, timestamp: number) => Promise<unknown>;
    ephemeral: (jid: string, seconds: number) => Promise<unknown>;
}

/** Custom socket helpers attached by Liora across core/socket modules. */
export interface LioraSocket extends WASocket {
    decodeJid: (jid: string | null) => string | null;
    downloadMedia: (msg: SerializedMessage | WAMessage | null | undefined) => Promise<Buffer>;
    downloadToFile: (
        msg: SerializedMessage | WAMessage,
        file: string,
        maxBytes?: number
    ) => Promise<string>;
    peekGroup: (id: string) => GroupMetadata | undefined;
    getGroup: (id: string) => Promise<GroupMetadata | null>;
    getName: (jid?: string | null, withoutContact?: boolean) => Promise<string>;
    prefix?: string | RegExp | (string | RegExp)[];
    store: MessageStore;
    storedMessages: (chat: string, limit: number) => WAMessage[];
    isInit?: boolean;
    reply: (
        jid: string,
        text?: unknown,
        quoted?: WAMessage | null,
        options?: MessageSendOptions
    ) => Promise<unknown>;
    sendPoll: (
        jid: string,
        name: string,
        values: string[],
        options?: { count?: number; announcement?: boolean } & MessageSendOptions
    ) => Promise<unknown>;
    sendEvent: (
        jid: string,
        event: proto.EventResponse,
        options?: MessageSendOptions
    ) => Promise<unknown>;
    sendContacts: (
        jid: string,
        contacts: ContactEntry[],
        options?: MessageSendOptions
    ) => Promise<unknown>;
    sendLocation: (
        jid: string,
        latitude: number,
        longitude: number,
        options?: { name?: string; address?: string } & MessageSendOptions
    ) => Promise<unknown>;
    sendStatus: (
        content: AnyMessageContent,
        options?: MessageSendOptions & { jids?: string[] }
    ) => Promise<unknown>;
    sendGroupStatus: (
        jid: string,
        content: AnyMessageContent,
        options?: MessageSendOptions
    ) => Promise<unknown>;
    chats: ChatsHelpers;
    events: EventEmitter;
    presenceOf: (jid: string) => unknown;
    isBlocked: (jid: string) => boolean;
    messageCap?: unknown;
    handler?: (update: unknown) => Promise<void>;
    connectionUpdate?: (update: unknown) => Promise<void>;
    credsUpdate?: () => Promise<void>;
}

/** Prefix matcher result pair: [exec result, regex] produced by matchPrefix in handler.ts. */
export type PrefixMatch = [RegExpExecArray | null, RegExp];

/** Context object passed to plugin command handlers. */
export interface PluginContext {
    sock: LioraSocket;
    args: string[];
    command: string;
    usedPrefix: string;
    match?: PrefixMatch;
    noPrefix: string;
    text: string;
    isOwner: boolean;
    isAdmin: boolean;
    isRAdmin: boolean;
    isBotAdmin: boolean;
    participants: GroupParticipant[];
    groupMetadata: Partial<GroupMetadata>;
    user: Partial<GroupParticipant>;
    bot: Partial<GroupParticipant>;
    chatUpdate: BaileysEventMap["messages.upsert"];
    __dirname: string;
    __filename: string;
    [key: string]: unknown;
}

/** Plugin event hook signature. */
type PluginEventHook = (payload: unknown, ctx: { sock: LioraSocket }) => Promise<void> | void;

/** Plugin command handler — a function with optional metadata properties. */
export interface PluginHandler {
    (m: SerializedMessage, context: PluginContext): Promise<void> | void;
    help?: string[];
    tags?: string[];
    command?: RegExp | RegExp[] | string;
    customPrefix?: string | RegExp | (string | RegExp)[];
    limit?: boolean;
    owner?: boolean;
    mods?: boolean;
    admin?: boolean;
    botAdmin?: boolean;
    group?: boolean;
    private?: boolean;
    rowner?: boolean;
    secret?: boolean;
    disabled?: boolean;
    beta?: boolean;
    register?: boolean;
    fail?: DfailFunction;
    all?: (
        this: LioraSocket,
        m: SerializedMessage,
        context: { chatUpdate: unknown; __dirname: string; __filename: string }
    ) => Promise<void> | void;
    events?: Record<string, PluginEventHook>;
    init?: () => Promise<void> | void;
    cleanup?: () => Promise<void> | void;
}

/** Plugin module shape (default export or named exports). Callable like PluginHandler. */
export type PluginModule = PluginHandler & {
    init?: () => Promise<void> | void;
    cleanup?: () => Promise<void> | void;
    events?: Record<string, PluginEventHook>;
    disabled?: boolean;
};

/** Registry of loaded plugins, keyed by relative file path. */
export type PluginRegistry = Record<string, PluginModule>;

/** Log level names supported by the logger. */
export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace";

/** Logger interface matching the runtime implementation in config.ts. */
export interface LioraLogger {
    fatal: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
    warn: (...args: unknown[]) => void;
    info: (...args: unknown[]) => void;
    debug: (...args: unknown[]) => void;
    trace: (...args: unknown[]) => void;
    child: (bindings?: Record<string, unknown>) => LioraLogger;
    isLevelEnabled: (level: string) => boolean;
    level: string;
}

/** Application configuration loaded from environment variables (config.ts). */
export interface LioraConfig {
    owner: string[];
    pairingNumber: string;
    pairingCode: string;
    watermark: string;
    author: string;
    stickpack: string;
    stickauth: string;
    thumbnailUrl: string | undefined;
    self: boolean;
    autoRead: boolean;
    autoReadStatus: boolean;
    autoTyping: boolean;
}

/** Startup/connection timestamp global. */
export interface AppTimestamp {
    start: Date;
    lastTick?: number;
    connect?: Date;
}

/** Message enriched by Liora's serialization layer (adds `chat`). */
type HelperMessage = WAMessage & { chat?: string };

/** Global loading-reaction helper. */
export type LoadingFunction = (
    m: HelperMessage | null | undefined,
    sock: LioraSocket | null | undefined,
    back?: boolean
) => Promise<void>;

/** Failure type keys for the dfail helper. */
export type FailureType = "owner" | "group" | "admin" | "botAdmin" | "restrict" | "self";

/** Global permission-failure helper. */
export type DfailFunction = (
    type: string,
    m: HelperMessage | null | undefined,
    sock: LioraSocket | null | undefined
) => Promise<void>;

/** Reconnect state global (lifecycle.ts). */
export interface ReconnectState {
    keepAliveTimer?: NodeJS.Timeout | null;
}
