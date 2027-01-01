export const motionTiming = {
    instant: 0,
    fast: 140,
    normal: 240,
    scene: 720,
    story: 1200,
} as const;

export const motionEasing = {
    out: "cubic-bezier(0.2, 0.8, 0.2, 1)",
    inOut: "cubic-bezier(0.65, 0, 0.35, 1)",
    steps: "steps(4, end)",
} as const;

export function reducedMotionQuery(): MediaQueryList | null {
    return typeof window === "undefined"
        ? null
        : window.matchMedia("(prefers-reduced-motion: reduce)");
}

export function prefersReducedMotion(): boolean {
    return reducedMotionQuery()?.matches ?? true;
}

export function animateElement(
    element: HTMLElement,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions
): Animation | null {
    if (prefersReducedMotion() || typeof element.animate !== "function") return null;
    return element.animate(keyframes, {
        easing: motionEasing.out,
        fill: "both",
        ...options,
        duration: options.duration ?? motionTiming.normal,
    });
}

export function scrollProgress(element: HTMLElement): number {
    const rect = element.getBoundingClientRect();
    const distance = rect.height - window.innerHeight;
    if (distance <= 0) return 0;
    return Math.min(1, Math.max(0, -rect.top / distance));
}

export function nextFrame(callback: FrameRequestCallback): number {
    return typeof window === "undefined" ? 0 : window.requestAnimationFrame(callback);
}
