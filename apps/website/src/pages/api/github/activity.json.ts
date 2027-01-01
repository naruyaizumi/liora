import { getBuildGithubSnapshot } from "../../../lib/github/build.js";

export const prerender = true;

export async function GET(): Promise<Response> {
    const snapshot = await getBuildGithubSnapshot();
    return new Response(JSON.stringify(snapshot), {
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=300, must-revalidate",
            "X-Content-Type-Options": "nosniff",
            "X-Liora-Cache": "static-build",
        },
    });
}
