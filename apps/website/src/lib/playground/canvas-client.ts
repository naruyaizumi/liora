import { renderPixelScene } from "../graphics/scene.js";
import type { DitherMethod } from "../graphics/dithering.js";
import { parseSpriteAtlas } from "../mascot/atlas.js";
import type { SpriteAtlas, SpriteFrame } from "../mascot/types.js";

function required<T extends Element>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Canvas lab is missing ${selector}`);
    return element;
}

function loadImage(source: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.decoding = "async";
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("The sprite atlas image could not be loaded."));
        image.src = source;
    });
}

export function initializeCanvasLab(root: HTMLElement): void {
    const canvas = required<HTMLCanvasElement>(root, "[data-pixel-canvas]");
    const palette = required<HTMLSelectElement>(root, "[data-canvas-palette]");
    const dither = required<HTMLSelectElement>(root, "[data-canvas-dither]");
    const scale = required<HTMLSelectElement>(root, "[data-canvas-scale]");
    const state = required<HTMLSelectElement>(root, "[data-canvas-state]");
    const frame = required<HTMLInputElement>(root, "[data-canvas-frame]");
    const frameOutput = required<HTMLOutputElement>(root, "[data-canvas-frame-output]");
    const play = required<HTMLButtonElement>(root, "[data-canvas-play]");
    const playLabel = required<HTMLElement>(root, "[data-canvas-play-label]");
    const exportButton = required<HTMLButtonElement>(root, "[data-canvas-export]");
    const status = required<HTMLElement>(root, "[data-canvas-status]");

    let atlas: SpriteAtlas | null = null;
    let spriteImage: HTMLImageElement | undefined;
    let frames: SpriteFrame[] = [];
    let frameIndex = 0;
    let sceneTime = 0;
    let playing = false;
    let animationFrame = 0;
    let previousTimestamp = 0;
    let previousRender = 0;
    let loadError = "";

    const render = () => {
        try {
            const currentFrame = frames[frameIndex];
            const metadata = renderPixelScene(canvas, {
                palette: palette.value,
                dither: dither.value as DitherMethod,
                scale: Number(scale.value),
                time: sceneTime,
                spriteImage,
                spriteFrame: currentFrame,
            });
            const frameLabel = frames.length
                ? ` · ${state.value} frame ${frameIndex + 1}/${frames.length}`
                : " · static fallback sprite";
            status.textContent = `${metadata.colors} palette colors · ${metadata.width}×${metadata.height} output · integer scale ${scale.value}×${frameLabel} · ${playing ? "playing" : "paused"}${loadError ? ` · ${loadError}` : ""}`;
            frameOutput.textContent = frames.length
                ? `${frameIndex + 1} / ${frames.length}`
                : "fallback";
        } catch (cause) {
            status.textContent =
                cause instanceof Error ? cause.message : "The Canvas scene could not be rendered.";
        }
    };

    const stopLoop = () => {
        if (animationFrame) cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        previousTimestamp = 0;
    };

    const tick = (timestamp: number) => {
        if (!playing || document.hidden) {
            animationFrame = 0;
            return;
        }
        const delta = previousTimestamp ? Math.min(100, timestamp - previousTimestamp) : 0;
        previousTimestamp = timestamp;
        sceneTime += delta;
        const current = frames[frameIndex];
        if (current && delta > 0) {
            const totalDuration = frames.reduce((total, item) => total + item.duration, 0);
            const stateStarted = sceneTime % totalDuration;
            let cursor = 0;
            let nextIndex = 0;
            for (let index = 0; index < frames.length; index += 1) {
                cursor += frames[index].duration;
                if (stateStarted < cursor) {
                    nextIndex = index;
                    break;
                }
            }
            frameIndex = nextIndex;
            frame.value = String(frameIndex);
        }
        if (timestamp - previousRender >= 80) {
            render();
            previousRender = timestamp;
        }
        animationFrame = requestAnimationFrame(tick);
    };

    const startLoop = () => {
        if (animationFrame || !playing || document.hidden) return;
        previousTimestamp = 0;
        animationFrame = requestAnimationFrame(tick);
    };

    const syncPlayback = () => {
        play.setAttribute("aria-pressed", String(playing));
        playLabel.textContent = playing ? "Pause" : "Play";
        if (playing) {
            render();
            startLoop();
        } else {
            stopLoop();
            render();
        }
    };

    const updateFrames = () => {
        frameIndex = 0;
        sceneTime = 0;
        frames = atlas?.frames.filter((item) => item.state === state.value) ?? [];
        frame.min = "0";
        frame.max = String(Math.max(0, frames.length - 1));
        frame.value = "0";
        frame.disabled = frames.length < 2;
        render();
    };

    play.addEventListener("click", () => {
        if (!atlas || frames.length === 0) {
            status.textContent = loadError || "The sprite atlas is still loading.";
            return;
        }
        playing = !playing;
        syncPlayback();
    });
    [palette, dither, scale].forEach((control) => control.addEventListener("change", render));
    state.addEventListener("change", updateFrames);
    frame.addEventListener("input", () => {
        playing = false;
        frameIndex = Math.max(0, Math.min(frames.length - 1, Number(frame.value)));
        sceneTime = frames.slice(0, frameIndex).reduce((total, item) => total + item.duration, 0);
        syncPlayback();
    });
    exportButton.addEventListener("click", () => {
        canvas.toBlob((blob) => {
            if (!blob) {
                status.textContent = "PNG export failed because the canvas returned no image data.";
                return;
            }
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `liora-${palette.value}-${dither.value}-${scale.value}x.png`;
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            status.textContent = `Exported ${link.download} locally. No image was uploaded.`;
        }, "image/png");
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopLoop();
        else if (playing) startLoop();
    });
    window.addEventListener("pagehide", stopLoop, { once: true });

    render();
    void (async () => {
        try {
            const response = await fetch("/sprites/liora-mascot-atlas.json", {
                headers: { Accept: "application/json" },
            });
            if (!response.ok)
                throw new Error(`Sprite atlas request failed with ${response.status}.`);
            const parsed = parseSpriteAtlas(await response.json());
            if (!parsed) throw new Error("The sprite atlas metadata is invalid.");
            atlas = parsed;
            spriteImage = await loadImage(parsed.image);
            play.disabled = false;
            loadError = "";
            updateFrames();
        } catch (cause) {
            loadError =
                cause instanceof Error
                    ? cause.message
                    : "Sprite atlas unavailable; static fallback active.";
            play.disabled = true;
            render();
        }
    })();
}
