import { parseSpriteAtlas } from "./atlas.js";
import {
    SequenceMatcher,
    konamiSequence,
    readDiscoveries,
    recordDiscovery,
} from "./easter-eggs.js";
import type { EasterEggId } from "./easter-eggs.js";
import { isMascotState, transitionMascot } from "./state-machine.js";
import type { MascotEventType, MascotState, SpriteFrame } from "./types.js";

function storageArea(kind: "local" | "session"): Storage | undefined {
    try {
        return kind === "local" ? window.localStorage : window.sessionStorage;
    } catch {
        return undefined;
    }
}

function hintForPath(pathname: string): string {
    if (pathname.startsWith("/docs")) return "Try “env” or “How do I create a plugin?” in Search.";
    if (pathname.startsWith("/activity"))
        return "Every chart links back to its GitHub source. Check the freshness label.";
    if (pathname.startsWith("/playground"))
        return "Change the dithering and pixel size. The Canvas output is real.";
    if (pathname.startsWith("/product"))
        return "Available means implemented, not production-guaranteed.";
    if (pathname.startsWith("/search"))
        return "Natural questions work. Try “Where is the environment configuration?”";
    return "Follow the signal. The world map is in the header.";
}

export function initMascot(root: HTMLElement): () => void {
    const canvas = root.querySelector<HTMLCanvasElement>("[data-mascot-canvas]");
    const activate = root.querySelector<HTMLButtonElement>("[data-mascot-activate]");
    const minimize = root.querySelector<HTMLButtonElement>("[data-mascot-minimize]");
    const restore = root.querySelector<HTMLButtonElement>("[data-mascot-restore]");
    const hint = root.querySelector<HTMLElement>("[data-mascot-hint]");
    const context2d = canvas?.getContext("2d");
    if (!canvas || !activate || !minimize || !restore || !hint || !context2d)
        return () => undefined;

    const local = storageArea("local");
    const session = storageArea("session");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sequence = new SequenceMatcher(konamiSequence);
    const discoveries = readDiscoveries(local);
    let image: HTMLImageElement | null = null;
    let frames = new Map<MascotState, SpriteFrame[]>();
    let current: MascotState = isMascotState(session?.getItem("liora-mascot-state"))
        ? (session.getItem("liora-mascot-state") as MascotState)
        : "idle";
    let frameIndex = 0;
    let frameTimer = 0;
    let hintTimer = 0;
    let idleTimer = 0;
    let scrollTimer = 0;
    let rocketTimer = 0;
    let scrollFrame = 0;
    let pointerFrame = 0;
    let destroyed = false;
    let visible = !document.hidden;
    const storedMinimized = local?.getItem("liora-mascot-minimized") ?? null;
    let minimized =
        storedMinimized === null
            ? window.matchMedia("(max-width: 1280px)").matches
            : storedMinimized === "true";
    let lastY = window.scrollY;
    let lastScrollTime = performance.now();
    let near = false;
    let pointerX = -1000;
    let pointerY = -1000;
    let activations: number[] = [];
    let brandActivations = 0;
    let context = "world";

    context2d.imageSmoothingEnabled = false;

    const clearTimers = () => {
        window.clearTimeout(frameTimer);
        window.clearTimeout(hintTimer);
        window.clearTimeout(idleTimer);
        window.clearTimeout(scrollTimer);
        window.clearTimeout(rocketTimer);
        if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
        if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
        scrollFrame = 0;
        pointerFrame = 0;
    };

    const draw = () => {
        const stateFrames = frames.get(current);
        const frame = stateFrames?.[frameIndex % Math.max(1, stateFrames.length)];
        context2d.clearRect(0, 0, canvas.width, canvas.height);
        if (image && frame) {
            context2d.drawImage(
                image,
                frame.x,
                frame.y,
                frame.width,
                frame.height,
                0,
                0,
                canvas.width,
                canvas.height
            );
        }
        root.dataset.state = current;
        root.dataset.frame = String(frameIndex);
        activate.setAttribute("aria-label", `Lio is ${current}. Activate for a contextual hint.`);
    };

    const hideHint = () => {
        window.clearTimeout(hintTimer);
        hint.hidden = true;
        activate.setAttribute("aria-expanded", "false");
    };

    const scheduleFrame = () => {
        window.clearTimeout(frameTimer);
        const stateFrames = frames.get(current);
        if (destroyed || !visible || minimized || motion.matches || !stateFrames?.length) return;
        const frame = stateFrames[frameIndex % stateFrames.length];
        frameTimer = window.setTimeout(() => {
            if (frameIndex >= stateFrames.length - 1 && !frame.loop) {
                frameIndex = 0;
                current = transitionMascot(current, { type: "reset" });
                draw();
                scheduleFrame();
                return;
            }
            frameIndex = (frameIndex + 1) % stateFrames.length;
            draw();
            scheduleFrame();
        }, frame.duration);
    };

    const restartIdle = () => {
        window.clearTimeout(idleTimer);
        if (minimized || document.hidden) return;
        idleTimer = window.setTimeout(() => emit("idle"), 20000);
    };

    const emit = (type: MascotEventType) => {
        const previous = current;
        const next = transitionMascot(current, { type });
        if (next !== current) frameIndex = 0;
        current = next;
        try {
            session?.setItem("liora-mascot-state", current);
        } catch {
            root.dataset.persistence = "unavailable";
        }
        draw();
        if (current !== previous) scheduleFrame();
        root.dispatchEvent(
            new CustomEvent("liora:mascot-state", {
                bubbles: true,
                detail: { state: current, previous },
            })
        );
    };

    const showHint = (message: string, duration = 4800) => {
        window.clearTimeout(hintTimer);
        hint.textContent = message;
        hint.hidden = false;
        activate.setAttribute("aria-expanded", "true");
        hintTimer = window.setTimeout(() => {
            hideHint();
            if (["speak", "react", "jump", "celebrate"].includes(current)) emit("reset");
        }, duration);
    };

    const discover = (id: EasterEggId, message: string) => {
        const first = !discoveries.has(id);
        const updated = recordDiscovery(local, id);
        updated.forEach((value) => discoveries.add(value));
        if (id === "konami-signal") document.documentElement.classList.add("egg-signal");
        if (id === "path-five") document.documentElement.classList.add("egg-path");
        showHint(first ? `Discovery: ${message}` : message);
        root.dispatchEvent(
            new CustomEvent("liora:discovery", { bubbles: true, detail: { id, first } })
        );
    };

    const syncMinimized = (persist = true) => {
        root.dataset.minimized = String(minimized);
        restore.hidden = !minimized;
        activate.tabIndex = minimized ? -1 : 0;
        minimize.tabIndex = minimized ? -1 : 0;
        if (minimized) {
            clearTimers();
            hideHint();
        } else {
            draw();
            scheduleFrame();
            restartIdle();
        }
        if (persist) {
            try {
                local?.setItem("liora-mascot-minimized", String(minimized));
            } catch {
                return;
            }
        }
    };

    const onActivate = () => {
        restartIdle();
        const now = performance.now();
        activations = [...activations.filter((value) => now - value < 1800), now];
        if (activations.length >= 3) {
            activations = [];
            emit("bottom");
            discover("lio-trio", "Three signals received. Lio remembers you.");
            return;
        }
        emit("activate");
        if (!hint.hidden) hideHint();
        else showHint(hintForPath(window.location.pathname));
    };

    const onMinimize = () => {
        minimized = true;
        syncMinimized();
        restore.focus();
    };

    const onRestore = () => {
        minimized = false;
        syncMinimized();
        emit("show");
        activate.focus();
    };

    const onScroll = () => {
        if (scrollFrame) return;
        scrollFrame = window.requestAnimationFrame(() => {
            scrollFrame = 0;
            if (minimized || motion.matches) {
                lastY = window.scrollY;
                return;
            }
            const y = window.scrollY;
            const now = performance.now();
            const delta = y - lastY;
            const elapsed = Math.max(1, now - lastScrollTime);
            const velocity = Math.abs(delta) / elapsed;
            const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
            if (Math.abs(delta) > 2) {
                if (delta > 120) emit("fall");
                else if (delta < -120) emit("top");
                else emit(velocity > 1.25 ? "run" : "walk");
                restartIdle();
            }
            if (y <= 4 && lastY > 4) {
                emit("top");
                root.dispatchEvent(
                    new CustomEvent("liora:boundary", {
                        bubbles: true,
                        detail: { boundary: "top" },
                    })
                );
            }
            if (max > 0 && max - y <= 6 && max - lastY > 6) {
                emit("bottom");
                root.dispatchEvent(
                    new CustomEvent("liora:boundary", {
                        bubbles: true,
                        detail: { boundary: "bottom" },
                    })
                );
            }
            lastY = y;
            lastScrollTime = now;
            window.clearTimeout(scrollTimer);
            scrollTimer = window.setTimeout(() => {
                if (["walk", "run", "fall", "jump"].includes(current)) emit("reset");
            }, 800);
        });
    };

    const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType === "touch" || motion.matches || minimized) return;
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (pointerFrame) return;
        pointerFrame = window.requestAnimationFrame(() => {
            pointerFrame = 0;
            const rect = activate.getBoundingClientRect();
            const dx = pointerX - (rect.left + rect.width / 2);
            const dy = pointerY - (rect.top + rect.height / 2);
            const distance = Math.hypot(dx, dy);
            if (distance < 150 && !near) {
                near = true;
                emit("pointer");
            } else if (distance > 230) {
                near = false;
            }
        });
    };

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") hideHint();
        const target = event.target;
        if (
            target instanceof HTMLElement &&
            (target.matches("input, textarea, select") || target.isContentEditable)
        )
            return;
        if (sequence.push(event.key.length === 1 ? event.key.toLowerCase() : event.key)) {
            emit("bottom");
            discover("konami-signal", "The old cartridge is awake.");
        }
    };

    const onBrandClick = () => {
        brandActivations += 1;
        if (brandActivations >= 5) {
            brandActivations = 0;
            emit("pointer");
            discover("path-five", "The Path mark opens a second route.");
        }
    };

    const onCommand = (event: Event) => {
        const command = (event as CustomEvent<{ command?: string }>).detail?.command;
        if (command === "rocket") {
            emit("rocket");
            discover("bottom-rocket", "Departure is a visualization, not a launch.");
            window.clearTimeout(rocketTimer);
            rocketTimer = window.setTimeout(() => emit("reset"), 3600);
        } else if (command === "origin") {
            emit("top");
            discover("origin-pixel", "Every route starts with a single input.");
        } else if (command === "crawlspace") {
            emit("think");
            discover("maintenance-crawlspace", "The boundary is inspectable too.");
        } else if (command === "reset") {
            emit("reset");
        }
    };

    const onVisibility = () => {
        visible = !document.hidden;
        if (!visible) {
            window.clearTimeout(frameTimer);
            emit("hide");
        } else {
            emit("show");
            scheduleFrame();
            restartIdle();
        }
    };

    const onMotionChange = () => {
        window.clearTimeout(frameTimer);
        frameIndex = 0;
        draw();
        scheduleFrame();
    };

    const onPageHide = () => {
        visible = false;
        window.clearTimeout(frameTimer);
    };

    const onPageShow = () => {
        visible = true;
        scheduleFrame();
    };

    const observer = new IntersectionObserver(
        (entries) => {
            const visibleEntry = entries.find((entry) => entry.isIntersecting);
            if (!visibleEntry || minimized || motion.matches) return;
            context = (visibleEntry.target as HTMLElement).dataset.mascotContext ?? "world";
            if (context === "engineering") emit("climb");
            else if (context === "activity") emit("pointer");
            else if (context === "playground") emit("speak");
            else if (context === "bottom") emit("bottom");
            else emit("think");
        },
        { rootMargin: "-20% 0px -60% 0px", threshold: 0 }
    );

    document
        .querySelectorAll<HTMLElement>("[data-mascot-context]")
        .forEach((section) => observer.observe(section));
    activate.addEventListener("click", onActivate);
    minimize.addEventListener("click", onMinimize);
    restore.addEventListener("click", onRestore);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);
    document
        .querySelectorAll("[data-brand-mark]")
        .forEach((mark) => mark.addEventListener("click", onBrandClick));
    window.addEventListener("liora:mascot-command", onCommand);
    motion.addEventListener("change", onMotionChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);

    syncMinimized(false);
    draw();
    restartIdle();

    fetch("/sprites/liora-mascot-atlas.json")
        .then((response) => {
            if (!response.ok) throw new Error("Sprite atlas unavailable");
            return response.json() as Promise<unknown>;
        })
        .then((value) => {
            const parsed = parseSpriteAtlas(value);
            if (!parsed) throw new Error("Invalid sprite atlas");
            const grouped = new Map<MascotState, SpriteFrame[]>();
            parsed.frames.forEach((frame) => {
                const stateFrames = grouped.get(frame.state) ?? [];
                stateFrames.push(frame);
                grouped.set(frame.state, stateFrames);
            });
            grouped.forEach((stateFrames) => stateFrames.sort((a, b) => a.index - b.index));
            frames = grouped;
            image = new Image();
            image.src = parsed.image;
            return image.decode();
        })
        .then(() => {
            if (destroyed) return;
            root.dataset.ready = "true";
            draw();
            scheduleFrame();
        })
        .catch(() => {
            if (!destroyed) root.dataset.ready = "error";
        });

    return () => {
        destroyed = true;
        clearTimers();
        observer.disconnect();
        activate.removeEventListener("click", onActivate);
        minimize.removeEventListener("click", onMinimize);
        restore.removeEventListener("click", onRestore);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("visibilitychange", onVisibility);
        document
            .querySelectorAll("[data-brand-mark]")
            .forEach((mark) => mark.removeEventListener("click", onBrandClick));
        window.removeEventListener("liora:mascot-command", onCommand);
        motion.removeEventListener("change", onMotionChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        image = null;
        frames = new Map();
    };
}
