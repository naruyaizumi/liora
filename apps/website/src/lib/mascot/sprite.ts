import type { MascotState } from "./types.js";

/**
 * Lio is drawn procedurally as a 16×16 pixel wanderer (pointed hat, cloak,
 * staff) instead of a static atlas, so every animation frame is authored
 * here and stays crisp at any integer scale.
 */

const PALETTE: Record<string, string> = {
    H: "#5a3a6a",
    h: "#3a2a4a",
    B: "#d9a441",
    S: "#e8b98a",
    E: "#221a2e",
    C: "#4a3560",
    c: "#33244a",
    F: "#8a5a30",
    G: "#64d8ff",
    L: "#2a1e38",
    P: "#ff8205",
    p: "#ffd800",
    f: "#fa500f",
};

const BASE: string[] = [
    "................",
    ".....hhhh.......",
    "....hHHHHh......",
    "....HHHHHH......",
    "...HHHHHHHH.....",
    "....BBBBBB......",
    "....SSSSSS......",
    "....SEESS.......",
    ".....SSSS.......",
    "...CCCCCC.......",
    "..CCCCCCCC......",
    "..CCCCCCCFF.....",
    "...CCCCCC.......",
    "...CC..CC.......",
    "...LL..LL.......",
    "..LLL..LLL......",
];

const WALK_A: string[] = [
    ...BASE.slice(0, 13),
    "...CC..CC.......",
    "....L..L........",
    "...LL..LL.......",
];

const WALK_B: string[] = [
    ...BASE.slice(0, 13),
    "...CC..CC.......",
    "...L....L.......",
    "..LL....LL......",
];

const JUMP: string[] = [
    ...BASE.slice(0, 13),
    "...CCCCCC.......",
    "....LLLL........",
    "................",
];

const CLIMB_A: string[] = [
    ...BASE.slice(0, 8),
    "..G..SSSS.......",
    "..F.CCCCCC......",
    ".F.CCCCCCCC.....",
    "..CCCCCC........",
    "...CC..CC.......",
    "...LL..LL.......",
    "..LLL..LLL......",
    "................",
];

const CLIMB_B: string[] = [
    ...BASE.slice(0, 8),
    "...G.SSSS.......",
    "...F.CCCCC......",
    "..F.CCCCCCCC....",
    "...CCCCCC.......",
    "...CC..CC.......",
    "....L..L........",
    "...LL..LL.......",
    "................",
];

const CELEBRATE: string[] = [
    "........G.......",
    "........F.......",
    ".....hhhh.......",
    "....hHHHHh......",
    "....HHHHHH......",
    "...HHHHHHHH.....",
    "....BBBBBB......",
    "....SSSSSS......",
    "....SEESS..G....",
    "..G.SSSS...F....",
    "..F.CCCCC.......",
    "...CCCCCCC......",
    "...CCCCCC.......",
    "...CC..CC.......",
    "...LL..LL.......",
    "..LLL..LLL......",
];

const THINK: string[] = [
    ...BASE.slice(0, 7),
    "....SEESS....o..",
    ".....SSSS.......",
    ...BASE.slice(9),
];

const SLEEP: string[] = [
    ...BASE.slice(0, 7),
    "....SESSE.......",
    ".....SSSS...z...",
    ...BASE.slice(9, 13),
    "...CC..CC.......",
    "...LL..LL.......",
    "................",
];

const CANOPY: string[] = [
    "....pppppp......",
    "..ppPPPPPPpp....",
    ".pPPPPPPPPPPp...",
    "..pPPp..pPPp....",
    ...BASE.slice(4),
];

const FLAME_ROWS: string[] = [
    ...BASE.slice(0, 12),
    ".....ff.........",
    "....ffff........",
    "....fFFf........",
    ".....ff.........",
];

const REACT: string[] = [
    ...BASE.slice(0, 6),
    "....SSSSSS..!...",
    "....SEESS.......",
    ...BASE.slice(8),
];

const ROCKET: string[] = [
    "................",
    ".....hhhh.......",
    "....hHHHHh......",
    "....HHHHHH......",
    "...HHHHHHHH.....",
    "....BBBBBB......",
    "....SSSSSS......",
    "....SEESS.......",
    "..G..SSSS..G....",
    ".FFF.CCCC.FFF...",
    "..FFCCCCCCFF....",
    "...cCCCCc.......",
    "...cc..cc.......",
    "....FF..FF......",
    "...FFF..FFF.....",
    "................",
];

export const mascotSpriteFrames: Record<MascotState, string[][]> = {
    idle: [BASE, BASE.map((row, y) => (y === 7 ? "....SESSS......." : row))],
    walk: [WALK_A, WALK_B],
    run: [WALK_A, WALK_B],
    jump: [JUMP],
    climb: [CLIMB_A, CLIMB_B],
    fall: [CANOPY],
    celebrate: [CELEBRATE],
    think: [THINK],
    speak: [BASE, REACT],
    sleep: [SLEEP],
    react: [REACT],
    rocket: [FLAME_ROWS],
};

const FRAME_DURATION: Record<MascotState, number> = {
    idle: 600,
    walk: 150,
    run: 90,
    jump: 320,
    climb: 170,
    fall: 260,
    celebrate: 240,
    think: 700,
    speak: 300,
    sleep: 900,
    react: 260,
    rocket: 120,
};

export function mascotFrameDuration(state: MascotState): number {
    return FRAME_DURATION[state];
}

export function drawMascotFrame(
    context: CanvasRenderingContext2D,
    state: MascotState,
    frameIndex: number,
    size: number
): void {
    const frames = mascotSpriteFrames[state] ?? mascotSpriteFrames.idle;
    const rows = frames[frameIndex % frames.length] ?? frames[0];
    const scale = size / 16;
    context.clearRect(0, 0, size, size);
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x += 1) {
            const color = PALETTE[row[x]];
            if (!color) continue;
            context.fillStyle = color;
            context.fillRect(Math.floor(x * scale), Math.floor(y * scale), Math.ceil(scale), Math.ceil(scale));
        }
    });
}
