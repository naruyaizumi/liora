/**
 * @file Voice and video call sessions on baileys-voip
 * @module lib/calls
 * @description Loads the call engine on first use, tracks live calls, plays media
 * into them and records them after announcing it in the call's chat.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { createWriteStream } from "node:fs";
import { mkdtemp, open, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { finished } from "node:stream/promises";
import { toOpus } from "#lib/converter.js";
import { isOwner } from "#lib/owner.js";

const POLICIES = ["ignore", "reject", "owner", "accept"];
const WAV_HEADER = 44;
const MAX_MEDIA_BYTES = 100 * 1024 * 1024;
const MAX_RECORD_BYTES = 16_000 * 2 * 60 * 30;
const VIDEO = { width: 640, height: 360, fps: 15 };
const RECORD_NOTICE = "This call is being recorded.";

const sessions = new Map();
let pending = null;
let policy = POLICIES.includes(process.env.CALL_INCOMING) ? process.env.CALL_INCOMING : "ignore";

const report = (message) => (e) => global.logger?.error({ error: e?.message }, message);

export function setIncomingPolicy(value) {
    if (!POLICIES.includes(value)) throw new Error(`Use ${POLICIES.join(" / ")}`);
    policy = value;
}

export const getIncomingPolicy = () => policy;

export const callsLoaded = () => !!pending;

export function getCalls(sock, load = () => import("baileys-voip")) {
    pending ??= start(sock, load).catch((e) => {
        pending = null;
        throw e;
    });
    return pending;
}

async function start(sock, load) {
    const voip = await load();
    const manager = voip.createCallManager(sock);
    const service = { voip, manager, sock };

    manager.on("error", report("Call manager error"));
    manager.on("incoming", (offer) => {
        answer(service, offer).catch(report("Incoming call failed"));
    });
    manager.on("missed", (callId, reason, info) => {
        global.logger?.info({ callId, reason, from: info?.from }, "Missed call");
    });
    manager.on("groupCallNotice", ({ from }) => {
        global.logger?.info({ from }, "Group call started");
    });

    return service;
}

async function answer(service, offer) {
    const owner = await isOwner(service.sock, [offer.caller, offer.callerPn]);

    global.logger?.info(
        { caller: offer.caller, group: offer.groupJid, video: offer.isVideo, policy },
        "Incoming call"
    );

    if (policy === "reject") return offer.reject();
    if (policy === "accept" || (policy === "owner" && owner)) {
        const call = await offer.accept({ video: offer.isVideo });
        track(service, call, offer.groupJid || offer.caller);
    }
}

export function track(service, call, chat) {
    if (sessions.has(call.id)) return sessions.get(call.id);

    const session = { service, call, chat, audio: null, video: null, dir: null, recording: null };
    sessions.set(call.id, session);

    const end = () => close(session).catch(report("Call cleanup failed"));

    call.on("error", report("Call error"));
    call.on("videoUpgradeRequest", () => {
        global.logger?.info({ callId: call.id }, "Peer asks for video, use: call camera on");
    });
    call.on("waitingRoom", (room) => {
        global.logger?.info({ callId: call.id, waiting: room.users?.length }, "Waiting room");
    });
    call.on("stateChange", (_, next) => {
        if (next.status === "ended") end();
    });
    if (call.status === "ended") end();

    return session;
}

async function close(session) {
    if (session.closed) return;
    session.closed = true;
    sessions.delete(session.call.id);

    session.audio?.stop();
    session.video?.stop();

    try {
        await stopRecording(session);
    } finally {
        if (session.dir) await rm(await session.dir, { recursive: true, force: true });
    }
}

export function currentSession() {
    const session = [...sessions.values()].at(-1);
    if (!session) throw new Error("No active call");
    return session;
}

export const listSessions = () => [...sessions.values()];

const workdir = (session) => (session.dir ??= mkdtemp(join(tmpdir(), "liora-call-")));

const createPlayer = (factory) => {
    const player = factory();
    player.on("error", report("Call player error"));
    return player;
};

export async function play(session, media, saveTo) {
    const { voip } = session.service;
    const isVideo = media.type === "videoMessage" || media.type === "ptvMessage";

    if (!isVideo && media.type !== "audioMessage") throw new Error("Reply to audio or video");

    const file = await saveTo(join(await workdir(session), `media-${Date.now()}`), MAX_MEDIA_BYTES);
    const previous = session.file;
    session.file = file;

    session.audio ??= createPlayer(voip.createAudioPlayer);
    session.call.subscribe(session.audio);
    session.audio.play(voip.createAudioResource(file));

    const withVideo = isVideo && session.call.videoEnabled;
    if (withVideo) {
        session.video ??= createPlayer(voip.createVideoPlayer);
        session.call.subscribe(session.video);
        session.video.play(voip.createVideoResource(file, VIDEO));
    } else {
        session.video?.stop();
    }

    if (previous) await rm(previous, { force: true });
    return withVideo;
}

const wavHeader = (size) => {
    const header = Buffer.alloc(WAV_HEADER);
    header.write("RIFF", 0);
    header.writeUInt32LE(36 + size, 4);
    header.write("WAVEfmt ", 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(16_000, 24);
    header.writeUInt32LE(32_000, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write("data", 36);
    header.writeUInt32LE(size, 40);
    return header;
};

export async function startRecording(session, replyTo, { video = false } = {}) {
    if (session.recording) throw new Error("Already recording");
    if (!session.chat) throw new Error("No chat to announce the recording in, not recording");
    if (video && session.call.isGroup) throw new Error("Video recording is for 1:1 calls only");

    const recording = { replyTo };
    session.recording = recording;

    try {
        await session.service.sock.sendMessage(session.chat, { text: RECORD_NOTICE });
        const dir = await workdir(session);

        recording.audioPath = join(dir, `record-${Date.now()}.wav`);
        recording.audio = session.call.receiver.subscribe();
        recording.sink = createWriteStream(recording.audioPath);
        recording.sink.on("error", report("Recording write failed"));
        recording.audio.on("error", report("Recording stream failed"));
        recording.sink.write(Buffer.alloc(WAV_HEADER));
        recording.audio.pipe(recording.sink);

        let bytes = 0;
        recording.audio.on("data", (chunk) => {
            bytes += chunk.length;
            if (bytes >= MAX_RECORD_BYTES && session.recording === recording) {
                stopRecording(session).catch(report("Recording stop failed"));
            }
        });

        if (video) {
            recording.videoPath = join(dir, `record-${Date.now()}.mp4`);
            recording.video = session.call.receiver.video();
            recording.writer = session.service.voip.createVideoFileWriter(recording.videoPath, {
                fps: VIDEO.fps,
            });
            recording.writer.on("error", report("Video recording failed"));
            recording.video.pipe(recording.writer);
        }
    } catch (e) {
        session.recording = null;
        throw e;
    }
}

export async function stopRecording(session) {
    const recording = session.recording;
    if (!recording?.sink) return false;
    session.recording = null;

    const { sock } = session.service;

    recording.audio.unpipe(recording.sink);
    recording.audio.destroy();
    if (!recording.sink.writableEnded) recording.sink.end();
    await finished(recording.sink);

    const size = (await stat(recording.audioPath)).size - WAV_HEADER;
    if (size > 0) {
        const handle = await open(recording.audioPath, "r+");
        try {
            await handle.write(wavHeader(size), 0, WAV_HEADER, 0);
        } finally {
            await handle.close();
        }

        const url = await toOpus(recording.audioPath, {
            maxSeconds: 0,
            output: `${recording.audioPath}.ogg`,
        });
        await sock.sendMessage(recording.replyTo, {
            audio: { url },
            mimetype: "audio/ogg; codecs=opus",
        });
    }

    if (recording.writer) {
        recording.video.unpipe(recording.writer);
        recording.video.destroy();
        recording.writer.end();
        await recording.writer.finished;
        await sock.sendMessage(recording.replyTo, { video: { url: recording.videoPath } });
    }

    return size > 0;
}

export async function destroyCalls() {
    if (!pending) return;
    const service = await pending;
    await Promise.allSettled(listSessions().map(close));
    await service.manager.destroy();
    pending = null;
}
