/**
 * Type declarations for untyped third-party packages.
 * Only declared after verifying actual runtime behavior.
 */

declare module "node-webpmux" {
    export interface WebpImage {
        load(input: string | Buffer | Uint8Array): Promise<void> | void;
        save(path?: string): Promise<Buffer>;
        exif: Buffer;
    }

    export interface WebpStatic {
        Image: new () => WebpImage;
        TYPE_LOSSY: number;
        TYPE_LOSSLESS: number;
        TYPE_EXTENDED: number;
    }

    const webp: WebpStatic;
    export default webp;
}

declare module "qrcode" {
    export function toString(
        text: string,
        options?: { type?: "terminal" | "utf8"; small?: boolean; margin?: number; width?: number }
    ): Promise<string>;
    export function toDataURL(text: string, options?: Record<string, unknown>): Promise<string>;
    export function toFile(
        path: string,
        text: string,
        options?: Record<string, unknown>
    ): Promise<void>;

    const qrcode: {
        toString: typeof toString;
        toDataURL: typeof toDataURL;
        toFile: typeof toFile;
    };

    export default qrcode;
}
