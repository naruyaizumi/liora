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
    return "Follow the signal. The playground labs live right on this page.";
}

const GREETINGS = [
    "Hi, I'm Lio. I walk the headings of this world — scroll and watch me hop along.",
    "No buttons needed. I'm already awake: try the theme picker in the header.",
    "Lio here. Scroll down and I'll climb the letter ladder to the next heading.",
];

interface Perch {
    x: number;
    y: number;
    label: string;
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
    const roamQuery = window.matchMedia("(min-width: 701px)");
    const sequence = new SequenceMatcher(konamiSequence);
    const discoveries = readDiscoveries(local);
    let current: MascotState = isMascotState(session?.getItem("liora-mascot-state"))
        ? (session.getItem("liora-mascot-state") as MascotState)
        : "idle";
    let frameIndex = 0;
    let frameTimer = 0;
    let hintTimer = 0;
    let idleTimer = 0;
    let roamFrame = 0;
    let destroyed = false;
    let visible = !document.hidden;
    const storedMinimized = local?.getItem("liora-mascot-minimized") ?? null;
    let minimized =
        storedMinimized === null ? !roamQuery.matches : storedMinimized === "true";
    let lastY = window.scrollY;
    let lastScrollTime = performance.now();
    let near = false;
    let pointerX = -1000;
    let pointerY = -1000;
    let activations: number[] = [];
    let brandActivations = 0;
    let context = "world";
    let perch: Perch = { x: 0, y: 0, label: "world" };
    let perchTarget: Perch = perch;
    let roaming = false;
    let greeted = false;

    context2d.imageSmoothingEnabled = false;

    const mascotSize = () => (roamQuery.matches ? 56 : 48);

    const clearTimers = () => {
        window.clearTimeout(frameTimer);
        window.clearTimeout(hintTimer);
        window.clearTimeout(idleTimer);
        if (roamFrame) window.cancelAnimationFrame(roamFrame);
        roamFrame = 0;
    };

    const draw = () => {
        drawMascotFrame(context2d, current, frameIndex, canvas.width);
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
        if (destroyed || !visible || minimized || motion.matches) return;
        frameTimer = window.setTimeout(() => {
            const frames = current;
            frameIndex = (frameIndex + 1) % 2;
            draw();
            if (frames !== current) return;
            scheduleFrame();
        }, mascotFrameDuration(current));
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

    const showHint = (message: string, duration = 5200) => {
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

    const headingFor = (section: HTMLElement): HTMLElement | null =>
        section.querySelector("h1, h2, h3, .section-heading h2, .section-heading");

    const computePerch = (): Perch => {
        const sections = Array.from(
            document.querySelectorAll<HTMLElement>("[data-mascot-context]")
        );
        const hero = document.querySelector<HTMLElement>("[data-pixel-world]");
        const probe = window.scrollY + window.innerHeight * 0.35;
        let active: HTMLElement | null = hero;
        for (const section of sections) {
            if (section.getBoundingClientRect().top + window.scrollY <= probe) active = section;
        }
        const host = active ?? hero;
        if (!host) return perch;
        const heading = headingFor(host) ?? host;
        const rect = heading.getBoundingClientRect();
        const label = host.dataset.mascotContext ?? "world";
        const letterOffset = (label.length % 5) * 14 - 28;
        const x = Math.min(
            Math.max(rect.left + rect.width * 0.5 - mascotSize() / 2 + letterOffset, 8),
            window.innerWidth - mascotSize() - 8
        );
        const y = Math.min(
            Math.max(rect.top - mascotSize() - 10, 8),
            window.innerHeight - mascotSize() - 8
        );
        return { x, y, label };
    };

    const stepRoam = () => {
        roamFrame = 0;
        if (destroyed || minimized || !roamQuery.matches || motion.matches) {
            roaming = false;
            return;
        }
        const dx = perchTarget.x - perch.x;
        const dy = perchTarget.y - perch.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 2) {
            const speed = Math.min(distance, distance > 240 ? 14 : 7);
            perch.x += (dx / distance) * speed;
            perch.y += (dy / distance) * speed;
            if (Math.abs(dy) > 30 && dy > 0) emit("top");
            else if (Math.abs(dy) > 30) emit("fall");
            else if (Math.abs(dx) > 4) emit("walk");
            roaming = true;
        } else if (roaming) {
            roaming = false;
            emit("climb");
            window.setTimeout(() => {
                if (!roaming) emit("reset");
            }, 900);
        }
        root.style.transform = `translate(${Math.round(perch.x)}px, ${Math.round(perch.y)}px)`;
        roamFrame = window.requestAnimationFrame(stepRoam);
    };

    const startRoam = () => {
        if (minimized || !roamQuery.matches || motion.matches) return;
        perchTarget = computePerch();
        if (!roamFrame) roamFrame = window.requestAnimationFrame(stepRoam);
    };

    const syncMinimized = (persist = true) => {
        root.dataset.minimized = String(minimized);
        restore.hidden = !minimized;
        activate.tabIndex = minimized ? -1 : 0;
        minimize.tabIndex = minimized ? -1 : 0;
        if (minimized) {
            clearTimers();
            hideHint();
            root.style.transform = "";
        } else {
            draw();
            scheduleFrame();
            restartIdle();
            startRoam();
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
        if (!roamFrame && roamQuery.matches && !minimized && !motion.matches) startRoam();
        const y = window.scrollY;
        const now = performance.now();
        const delta = y - lastY;
        const elapsed = Math.max(1, now - lastScrollTime);
        const velocity = Math.abs(delta) / elapsed;
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (Math.abs(delta) > 2 && !roaming) {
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
    };

    const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType === "touch" || motion.matches || minimized) return;
        pointerX = event.clientX;
        pointerY = event.clientY;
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
            window.setTimeout(() => emit("reset"), 3600);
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
            startRoam();
        }
    };

    const onMotionChange = () => {
        window.clearTimeout(frameTimer);
        frameIndex = 0;
        draw();
        scheduleFrame();
        startRoam();
    };

    const onRoamQueryChange = () => {
        if (!roamQuery.matches && storedMinimized === null) {
            minimized = true;
            syncMinimized(false);
        } else if (roamQuery.matches && storedMinimized === null) {
            minimized = false;
            syncMinimized(false);
        }
    };

    const onPageHide = () => {
        visible = false;
        window.clearTimeout(frameTimer);
    };

    const onPageShow = () => {
        visible = true;
        scheduleFrame();
        startRoam();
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
            startRoam();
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
    window.addEventListener("resize", startRoam, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);
    document
        .querySelectorAll("[data-brand-mark]")
        .forEach((mark) => mark.addEventListener("click", onBrandClick));
    window.addEventListener("liora:mascot-command", onCommand);
    motion.addEventListener("change", onMotionChange);
    roamQuery.addEventListener("change", onRoamQueryChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);

    syncMinimized(false);
    draw();
    restartIdle();
    root.dataset.ready = "true";
    startRoam();

    if (!greeted) {
        greeted = true;
        window.setTimeout(() => {
            if (!minimized && !motion.matches)
                showHint(GREETINGS[Math.floor(Math.random() * GREETINGS.length)]);
        }, 1400);
    }

    return () => {
        destroyed = true;
        clearTimers();
        observer.disconnect();
        activate.removeEventListener("click", onActivate);
        minimize.removeEventListener("click", onMinimize);
        restore.removeEventListener("click", onRestore);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", startRoam);
        window.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("visibilitychange", onVisibility);
        document
            .querySelectorAll("[data-brand-mark]")
            .forEach((mark) => mark.removeEventListener("click", onBrandClick));
        window.removeEventListener("liora:mascot-command", onCommand);
        motion.removeEventListener("change", onMotionChange);
        roamQuery.removeEventListener("change", onRoamQueryChange);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
    };
}
