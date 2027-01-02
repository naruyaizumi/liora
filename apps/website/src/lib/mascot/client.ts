import {
    SequenceMatcher,
    konamiSequence,
    readDiscoveries,
    recordDiscovery,
} from "./easter-eggs.js";
import type { EasterEggId } from "./easter-eggs.js";
import { drawMascotFrame, mascotFrameDuration } from "./sprite.js";
import { isMascotState, transitionMascot } from "./state-machine.js";
import type { MascotEventType, MascotState } from "./types.js";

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
    if (pathname.startsWith("/product"))
        return "Available means implemented, not production-guaranteed.";
    if (pathname.startsWith("/search"))
        return "Natural questions work. Try “Where is the environment configuration?”";
    return "The playground labs live right on this page — scroll to #playground.";
}

const IDLE_HINTS = [
    "Lio here. I walk the embroidered line under the header — pull the rope up there for the map.",
    "Drag me and let go: I'll fly, then fall back with my parachute.",
    "Scroll fast down and I open the parachute; scroll up and the rocket fires.",
];

const GRAVITY = 2600;
const PARACHUTE_FALL_SPEED = 70;
const ROCKET_BOOST = -1500;
const SIZE = 44;

type AirMode = "ground" | "parachute" | "rocket" | "thrown" | "follow";

export function initMascot(root: HTMLElement): () => void {
    const canvas = root.querySelector<HTMLCanvasElement>("[data-mascot-canvas]");
    const activate = root.querySelector<HTMLButtonElement>("[data-mascot-activate]");
    const hint = root.querySelector<HTMLElement>("[data-mascot-hint]");
    const context2d = canvas?.getContext("2d");
    if (!canvas || !activate || !hint || !context2d) return () => undefined;

    const local = storageArea("local");
    const session = storageArea("session");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sequence = new SequenceMatcher(konamiSequence);
    const discoveries = readDiscoveries(local);
    let current: MascotState = isMascotState(session?.getItem("liora-mascot-state"))
        ? (session.getItem("liora-mascot-state") as MascotState)
        : "idle";
    let frameIndex = 0;
    let frameTimer = 0;
    let hintTimer = 0;
    let physicsFrame = 0;
    let destroyed = false;
    let visible = !document.hidden;
    let lastY = window.scrollY;
    let lastScrollTime = performance.now();
    let brandActivations = 0;
    let greeted = false;

    // Physics state. The mascot walks/idles only on the embroidered header
    // line (its ground); everything else is airborne with gravity.
    let x = 96;
    let y = 0;
    let vx = 0;
    let vy = 0;
    let mode: AirMode = "ground";
    let patrolDir = 1;
    let pointerX = -1000;
    let pointerY = -1000;
    let pointerDown = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragLastX = 0;
    let dragLastY = 0;
    let dragLastT = 0;
    let dragMoved = false;

    context2d.imageSmoothingEnabled = false;

    const header = document.querySelector<HTMLElement>("[data-site-header]");
    const footer = document.querySelector<HTMLElement>("footer, [data-site-footer]");
    // Gravity has two floors: the embroidered header line, and the footer's
    // top edge when the page is scrolled to the bottom.
    const groundY = () => {
        const headerGround = (header?.offsetHeight ?? 112) - 4 - SIZE;
        if (footer) {
            const doc = document.documentElement;
            const nearBottom = window.scrollY + window.innerHeight >= doc.scrollHeight - 140;
            const top = footer.getBoundingClientRect().top;
            if (nearBottom && top < window.innerHeight && top > 40) return top - 4 - SIZE;
        }
        return headerGround;
    };

    const clearTimers = () => {
        window.clearTimeout(frameTimer);
        window.clearTimeout(hintTimer);
        if (physicsFrame) window.cancelAnimationFrame(physicsFrame);
        physicsFrame = 0;
    };

    const draw = () => {
        drawMascotFrame(context2d, current, frameIndex, canvas.width);
        root.dataset.state = current;
        root.dataset.mode = mode;
        root.dataset.frame = String(frameIndex);
        activate.setAttribute("aria-label", `Lio is ${current} on the header line. Activate for a hint.`);
    };

    const hideHint = () => {
        window.clearTimeout(hintTimer);
        hint.hidden = true;
        activate.setAttribute("aria-expanded", "false");
    };

    const scheduleFrame = () => {
        window.clearTimeout(frameTimer);
        if (destroyed || !visible || motion.matches) return;
        frameTimer = window.setTimeout(() => {
            frameIndex = (frameIndex + 1) % 2;
            draw();
            scheduleFrame();
        }, mascotFrameDuration(current));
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

    const showHint = (message: string, duration = 5200) => {
        window.clearTimeout(hintTimer);
        hint.textContent = message;
        hint.hidden = false;
        activate.setAttribute("aria-expanded", "true");
        hintTimer = window.setTimeout(hideHint, duration);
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

    const setAirborne = (next: AirMode) => {
        if (mode === next) return;
        mode = next;
        if (next === "parachute") emit("fall");
        else if (next === "rocket") emit("rocket");
        else if (next === "thrown" || next === "follow") emit("top");
        else if (Math.abs(vx) > 40) emit("walk");
        else emit("reset");
        draw();
    };

    let lastPhysics = 0;
    const physics = (time: number) => {
        physicsFrame = 0;
        if (destroyed || !visible) return;
        const dt = Math.min(0.05, lastPhysics ? (time - lastPhysics) / 1000 : 0.016);
        lastPhysics = time;
        const ground = groundY();

        if (mode === "ground") {
            // Patrol the embroidered line: walk, never float.
            x += patrolDir * 26 * dt;
            const maxX = Math.max(40, window.innerWidth - SIZE - 24);
            if (x > maxX) {
                x = maxX;
                patrolDir = -1;
            } else if (x < 24) {
                x = 24;
                patrolDir = 1;
            }
            y += (ground - y) * Math.min(1, dt * 10);
            if (Math.abs(ground - y) < 0.5) y = ground;
            vy = 0;
            if (Math.abs(vx) > 4) emit("walk");
            else if (current !== "idle" && current !== "sleep") emit("reset");
        } else {
            if (mode === "parachute") {
                vy = Math.min(vy + GRAVITY * dt * 0.08, PARACHUTE_FALL_SPEED);
            } else if (mode === "rocket") {
                vy += GRAVITY * dt * 0.25;
                if (vy < ROCKET_BOOST * 0.4) vy = Math.max(vy, ROCKET_BOOST * 0.4);
                if (y < 60) {
                    y = 60;
                    vy = 0;
                    setAirborne("ground");
                }
            } else if (mode === "follow") {
                const dx = pointerX - (x + SIZE / 2);
                const dy = pointerY - (y + SIZE / 2);
                vx += dx * 14 * dt;
                vy += dy * 14 * dt;
                vx *= 0.86;
                vy *= 0.86;
                vy += GRAVITY * dt;
            } else {
                vy += GRAVITY * dt;
            }
            x += vx * dt;
            y += vy * dt;
            x = Math.min(Math.max(x, 4), window.innerWidth - SIZE - 4);
            if (y >= ground) {
                y = ground;
                if (Math.abs(vy) > 320) {
                    vy = -vy * 0.28;
                    y = ground - 1;
                } else {
                    vy = 0;
                    vx = 0;
                    setAirborne("ground");
                }
            }
        }
        root.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        physicsFrame = window.requestAnimationFrame(physics);
    };

    const onActivate = () => {
        if (hint.hidden) showHint(hintForPath(window.location.pathname));
        else hideHint();
    };

    const onScroll = () => {
        const scrollPos = window.scrollY;
        const now = performance.now();
        const delta = scrollPos - lastY;
        const elapsed = Math.max(1, now - lastScrollTime);
        const velocity = delta / elapsed;
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (!motion.matches) {
            if (delta > 60 && velocity > 0.9 && mode === "ground") {
                y = Math.max(8, y - 26);
                vy = -140;
                setAirborne("parachute");
            } else if (delta < -60 && velocity < -0.9 && (mode === "ground" || mode === "parachute")) {
                vy = ROCKET_BOOST;
                setAirborne("rocket");
            }
        }
        if (scrollPos <= 4 && lastY > 4) {
            emit("top");
            root.dispatchEvent(
                new CustomEvent("liora:boundary", { bubbles: true, detail: { boundary: "top" } })
            );
        }
        if (max > 0 && max - scrollPos <= 6 && max - lastY > 6) {
            emit("bottom");
            root.dispatchEvent(
                new CustomEvent("liora:boundary", { bubbles: true, detail: { boundary: "bottom" } })
            );
        }
        lastY = scrollPos;
        lastScrollTime = now;
    };

    const onPointerDown = (event: PointerEvent) => {
        const rect = activate.getBoundingClientRect();
        if (
            event.clientX < rect.left - 8 ||
            event.clientX > rect.right + 8 ||
            event.clientY < rect.top - 8 ||
            event.clientY > rect.bottom + 8
        )
            return;
        pointerDown = true;
        dragMoved = false;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        dragLastX = event.clientX;
        dragLastY = event.clientY;
        dragLastT = performance.now();
        activate.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (!pointerDown) return;
        if (Math.hypot(event.clientX - dragStartX, event.clientY - dragStartY) > 8) dragMoved = true;
        if (dragMoved && mode === "ground") {
            setAirborne("thrown");
        }
        if (mode === "thrown" || mode === "follow") {
            const now = performance.now();
            const dt = Math.max(1, now - dragLastT) / 1000;
            vx = (event.clientX - dragLastX) / dt;
            vy = (event.clientY - dragLastY) / dt;
            x = event.clientX - SIZE / 2;
            y = event.clientY - SIZE / 2;
            dragLastX = event.clientX;
            dragLastY = event.clientY;
            dragLastT = now;
        }
    };

    const onPointerUp = (event: PointerEvent) => {
        if (!pointerDown) return;
        pointerDown = false;
        if (!dragMoved) {
            onActivate();
            return;
        }
        const now = performance.now();
        const dt = Math.max(1, now - dragLastT) / 1000;
        vx = Math.max(-2400, Math.min(2400, (event.clientX - dragLastX) / dt));
        vy = Math.max(-2400, Math.min(2400, (event.clientY - dragLastY) / dt));
        if (mode === "thrown") {
            if (Math.abs(vy) > 500 && vy < 0) {
                // Flung upward: parachute catches the fall on the way down.
            }
            draw();
        } else {
            setAirborne("ground");
        }
    };

    const onClickFollow = () => {
        if (pointerDown || dragMoved) return;
        if (mode === "ground") setAirborne("follow");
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
            vy = ROCKET_BOOST;
            setAirborne("rocket");
            discover("bottom-rocket", "Departure is a visualization, not a launch.");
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
            if (!physicsFrame) physicsFrame = window.requestAnimationFrame(physics);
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
        if (!physicsFrame) physicsFrame = window.requestAnimationFrame(physics);
    };

    const idleHintLoop = () => {
        if (destroyed) return;
        if (mode === "ground" && (current === "idle" || current === "sleep") && hint.hidden) {
            showHint(IDLE_HINTS[Math.floor(Math.random() * IDLE_HINTS.length)], 6000);
        }
        window.setTimeout(idleHintLoop, 14000);
    };

    activate.addEventListener("click", onActivate);
    activate.addEventListener("pointerdown", onPointerDown);
    activate.addEventListener("pointermove", onPointerMove);
    activate.addEventListener("pointerup", onPointerUp);
    activate.addEventListener("pointercancel", onPointerUp);
    activate.addEventListener("pointerdown", onClickFollow);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", () => {
        x = Math.min(Math.max(x, 4), window.innerWidth - SIZE - 4);
    });
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);
    document
        .querySelectorAll("[data-brand-mark]")
        .forEach((mark) => mark.addEventListener("click", onBrandClick));
    window.addEventListener("liora:mascot-command", onCommand);
    motion.addEventListener("change", onMotionChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);

    y = groundY();
    draw();
    scheduleFrame();
    physicsFrame = window.requestAnimationFrame(physics);
    root.dataset.ready = "true";

    if (!greeted) {
        greeted = true;
        window.setTimeout(() => {
            if (!motion.matches) showHint(IDLE_HINTS[0]);
        }, 1400);
    }
    window.setTimeout(idleHintLoop, 14000);

    return () => {
        destroyed = true;
        clearTimers();
        activate.removeEventListener("click", onActivate);
        activate.removeEventListener("pointerdown", onPointerDown);
        activate.removeEventListener("pointermove", onPointerMove);
        activate.removeEventListener("pointerup", onPointerUp);
        activate.removeEventListener("pointercancel", onPointerUp);
        activate.removeEventListener("pointerdown", onClickFollow);
        window.removeEventListener("scroll", onScroll);
        document.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("visibilitychange", onVisibility);
        document
            .querySelectorAll("[data-brand-mark]")
            .forEach((mark) => mark.removeEventListener("click", onBrandClick));
        window.removeEventListener("liora:mascot-command", onCommand);
        motion.removeEventListener("change", onMotionChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
    };
}
