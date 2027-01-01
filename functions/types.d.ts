/// <reference types="@cloudflare/workers-types" />

interface Env {
    GITHUB_CACHE?: KVNamespace;
    GITHUB_TOKEN?: string;
    GITHUB_WEBHOOK_SECRET?: string;
    ASSETS: Fetcher;
}
