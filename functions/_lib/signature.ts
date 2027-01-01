function signatureBytes(signature: string): Uint8Array | null {
    const match = /^sha256=([a-f0-9]{64})$/i.exec(signature);
    if (!match) return null;
    const bytes = new Uint8Array(32);
    for (let index = 0; index < 32; index += 1) {
        bytes[index] = Number.parseInt(match[1].slice(index * 2, index * 2 + 2), 16);
    }
    return bytes;
}

function arrayBuffer(bytes: Uint8Array): ArrayBuffer {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return copy.buffer;
}

export async function verifyGithubSignature(
    body: Uint8Array,
    secret: string,
    signature: string | null
): Promise<boolean> {
    if (!signature || secret.length < 16) return false;
    const expected = signatureBytes(signature);
    if (!expected) return false;
    try {
        const key = await crypto.subtle.importKey(
            "raw",
            arrayBuffer(new TextEncoder().encode(secret)),
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["verify"]
        );
        return await crypto.subtle.verify("HMAC", key, arrayBuffer(expected), arrayBuffer(body));
    } catch {
        return false;
    }
}
