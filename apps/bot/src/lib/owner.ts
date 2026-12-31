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
import type { LioraSocket } from "../types/index.ts";

const resolved = new Map<string, string>();

export const ownerEntries = (owners: string[] = global.config.owner): string[] =>
    owners
        .map((owner) => String(owner).trim())
        .map((owner) =>
            owner.includes("@") ? jidNormalizedUser(owner) : owner.replace(/[^0-9]/g, "")
        )
        .filter(Boolean);

export async function resolveOwners(
    sock: LioraSocket,
    owners: string[] = global.config.owner
): Promise<void> {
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
            if (lid) resolved.set(sock.decodeJid(lid) || lid, entry);
        } catch (e) {
            global.logger?.warn(
                { owner: entry, error: (e as Error).message },
                "Owner LID not found yet"
            );
        }
    }
}

export async function isOwner(
    sock: LioraSocket,
    jids: (string | null | undefined)[],
    owners: string[] = global.config.owner
): Promise<boolean> {
    const entries = ownerEntries(owners);
    if (!entries.length) return false;

    const ids = new Set(
        jids.filter(Boolean).map((jid) => sock.decodeJid(jid as string) || (jid as string))
    );
    for (const id of [...ids]) {
        if (!isLidUser(id)) continue;
        try {
            const pn = await sock.signalRepository?.lidMapping?.getPNForLID(id);
            if (pn) ids.add(sock.decodeJid(pn) || pn);
        } catch (e) {
            global.logger?.debug({ id, error: (e as Error).message }, "Phone number lookup failed");
        }
    }

    return [...ids].some((id) => {
        if (!isPnUser(id) && !isLidUser(id)) return false;
        if (entries.includes(resolved.get(id) as string)) return true;
        const user = jidDecode(id)?.user;
        return entries.some((entry) => (entry.includes("@") ? entry === id : entry === user));
    });
}
