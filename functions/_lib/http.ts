export function jsonResponse(value: unknown, status = 200, headers: HeadersInit = {}): Response {
    const responseHeaders = new Headers(headers);
    responseHeaders.set("Content-Type", "application/json; charset=utf-8");
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    if (!responseHeaders.has("Cache-Control")) responseHeaders.set("Cache-Control", "no-store");
    return new Response(JSON.stringify(value), { status, headers: responseHeaders });
}

export function methodNotAllowed(allow: string): Response {
    return jsonResponse({ error: "Method not allowed" }, 405, { Allow: allow });
}

export async function readLimitedBody(request: Request, maxBytes: number): Promise<Uint8Array> {
    const declared = Number(request.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) throw new Error("BODY_TOO_LARGE");
    if (!request.body) return new Uint8Array();
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel();
            throw new Error("BODY_TOO_LARGE");
        }
        chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    chunks.forEach((chunk) => {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    });
    return bytes;
}
