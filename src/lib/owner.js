/**
 * @file Owner identity matching by phone number, JID or LID
 * @module lib/owner
 * @description OWNERS entries are phone numbers in international format. Their
 * LIDs are looked up once connected, and a sender's LID is mapped back to a
 * phone number, so either addressing form matches.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { isLidUser, isPnUser, jidDecode, jidNormalizedUser } from "baileys";

const resolved = new Map();

export const ownerEntries = (owners = global.config.owner) =>
    owners
        .map((owner) => String(owner).trim())
        .map((owner) =>
            owner.includes("@") ? jidNormalizedUser(owner) : owner.replace(/[^0-9]/g, "")
        )
        .filter(Boolean);

export async function resolveOwners(sock, owners = global.config.owner) {
    const mapping = sock.signalRepository?.lidMapping;

    for (const entry of ownerEntries(owners)) {
        if (entry.includes("@")) continue;
        if (entry.startsWith("0")) {
            global.logger?.warn(
                { owner: entry },
                "OWNERS numbers need the country code, for example 62812..."
            );
            continue;
        }
        try {
            const lid = await mapping?.getLIDForPN(`${entry}@s.whatsapp.net`);
            if (lid) resolved.set(sock.decodeJid(lid), entry);
        } catch (e) {
            global.logger?.warn({ owner: entry, error: e.message }, "Owner LID not found yet");
        }
    }
}

export async function isOwner(sock, jids, owners = global.config.owner) {
    const entries = ownerEntries(owners);
    if (!entries.length) return false;

    const ids = new Set(jids.filter(Boolean).map((jid) => sock.decodeJid(jid)));
    for (const id of [...ids]) {
        if (!isLidUser(id)) continue;
        try {
            const pn = await sock.signalRepository?.lidMapping?.getPNForLID(id);
            if (pn) ids.add(sock.decodeJid(pn));
        } catch (e) {
            global.logger?.debug({ id, error: e.message }, "Phone number lookup failed");
        }
    }

    return [...ids].some((id) => {
        if (!isPnUser(id) && !isLidUser(id)) return false;
        if (entries.includes(resolved.get(id))) return true;
        const user = jidDecode(id)?.user;
        return entries.some((entry) => (entry.includes("@") ? entry === id : entry === user));
    });
}
