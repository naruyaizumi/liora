import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateWAMessage, proto, useSqliteAuthState } from "baileys";
import { serialize } from "#core/message/prototype.js";
import { loadPlugins } from "#core/plugins.js";
import { naruyaizumi } from "#core/socket/client.js";
import { socketConfig } from "#core/socket/options.js";
import { openStore } from "#core/store/database.js";
import { handler } from "../../src/handler.js";

export const PLUGINS = join(import.meta.dirname, "../../src/plugins");
export const GROUP = "123@g.us";
export const now = () => Math.floor(Date.now() / 1000);

const quiet = {
    level: "silent",
    child: () => quiet,
    trace() {},
    debug() {},
    info() {},
    warn() {},
    error() {},
    fatal() {},
};

export const member = (id, phoneNumber, admin = null) => ({ id, phoneNumber, admin });

export const dm = (number) => ({ remoteJid: `${number}@s.whatsapp.net` });

export const inGroup = (lid, number) => ({
    remoteJid: GROUP,
    participant: lid,
    participantAlt: `${number}@s.whatsapp.net`,
});

export async function createBot({ plugins = false } = {}) {
    if (!proto.WebMessageInfo.prototype.react) serialize();

    const dir = mkdtempSync(join(tmpdir(), "liora-test-"));
    const auth = await useSqliteAuthState({ dbPath: ":memory:" });
    auth.state.creds.me = { id: "62999:4@s.whatsapp.net", lid: "999:4@lid", name: "Liora" };

    const store = openStore(join(dir, "store.db"));
    const config = socketConfig({
        state: auth.state,
        version: [2, 3000, 1],
        logger: quiet,
        store,
        env: {},
    });
    const sock = naruyaizumi(config, store);

    const sent = [];
    const read = [];
    const upload = async () => ({ mediaUrl: "https://mmg.whatsapp.net/u", directPath: "/u" });

    sock.participants = [
        member("111@lid", "628111@s.whatsapp.net", "admin"),
        member("222@lid", "628222@s.whatsapp.net"),
        member("999@lid", "62999@s.whatsapp.net", "admin"),
    ];
    sock.groupMetadata = async (id) => ({ id, subject: "Test", participants: sock.participants });
    sock.readMessages = async (keys) => read.push(...keys.map((key) => key.id));
    sock.sendPresenceUpdate = async () => {};
    sock.sendMessage = async (jid, content, options) => {
        if (content.react || content.delete) {
            sent.push({ jid, content });
            return {};
        }
        const msg = await generateWAMessage(jid, content, {
            userJid: sock.user.id,
            upload,
            logger: quiet,
            ...options,
        });
        sent.push({ jid, content, message: msg.message, key: msg.key });
        sock.messageRetryManager?.addRecentMessage(jid, msg.key.id, msg.message);
        sock.ev.emit("messages.upsert", { type: "append", messages: [msg] });
        return msg;
    };

    global.plugins = {};
    if (plugins) await loadPlugins(PLUGINS);

    let sequence = 0;
    const deliver = async (message, key = {}, { age = 0, type = "notify" } = {}) => {
        sent.length = 0;
        const raw = proto.WebMessageInfo.create({
            key: { fromMe: false, id: `IN${++sequence}`, ...dm("62888"), ...key },
            messageTimestamp: now() - age,
            message: proto.Message.create(message),
        });
        if (key.participantAlt) raw.key.participantAlt = key.participantAlt;
        const update = { type, messages: [raw] };
        sock.ev.emit("messages.upsert", update);
        await handler.call(sock, update);
        return raw.key;
    };

    const say = (text, key, options) => deliver({ conversation: text }, key, options);

    const texts = () => sent.map((item) => item.content.text || "");

    const close = () => {
        store.close();
        auth.close?.();
        rmSync(dir, { recursive: true, force: true });
    };

    return { sock, store, sent, read, deliver, say, texts, close, dir, config };
}
