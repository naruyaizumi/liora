import type { MascotState } from "./types.js";

/**
 * Lio is the Mistral head logo drawn as a 16×16 pixel mark: a block "M"
 * stacked in the Mistral gradient (yellow → red). Airborne states add
 * props: a parachute canopy when falling, a rocket flame when boosting.
 */

const M_ROWS: Array<[string, string]> = [
    ["X..............X", "#ffd800"],
    ["XX............XX", "#ffd800"],
    ["XXX..........XXX", "#ffd800"],
    ["XXXX........XXXX", "#ffaf00"],
    ["XXXXX......XXXXX", "#ffaf00"],
    ["XXXXXX....XXXXXX", "#ffaf00"],
    ["XXXXXXX..XXXXXXX", "#ff8205"],
    ["XXXXXXXXXXXXXXXX", "#ff8205"],
    ["XXXXXXXXXXXXXXXX", "#fa500f"],
    ["XXX..........XXX", "#fa500f"],
    ["XX............XX", "#e10500"],
    ["X..............X", "#e10500"],
    ["X..............X", "#e10500"],
    ["X..............X", "#e10500"],
    ["X..............X", "#e10500"],
    ["X..............X", "#e10500"],
];

const CANOPY: Array<[string, string]> = [
    ["....PPPPPPPP....", "#ff8205"],
    ["..PPPPPPPPPPPP..", "#ffaf00"],
    ["PPPPPPPPPPPPPPPP", "#ffd800"],
    [".PPPPPPPPPPPPPP.", "#ffaf00"],
];

const FLAME: Array<[string, string]> = [
    ["......FF........", "#ffd800"],
    [".....FFFF.......", "#ff8205"],
    [".....FFFF.......", "#fa500f"],
    ["......FF........", "#e10500"],
];

const BASE = M_ROWS;

const WALK = BASE.map(([row, color], y) => [y >= 8 ? row.slice(1) + row[0] : row, color] as [string, string]);

const CANOPY_ROWS: Array<[string, string]> = [...CANOPY, ...BASE.slice(4)];
const ROCKET_ROWS: Array<[string, string]> = [...BASE.slice(0, 12), ...FLAME];

export const mascotSpriteFrames: Record<MascotState, Array<Array<[string, string]>>> = {
    idle: [BASE],
    walk: [BASE, WALK],
    run: [WALK, BASE],
    jump: [BASE],
    climb: [WALK],
    fall: [CANOPY_ROWS],
    celebrate: [BASE, WALK],
    think: [BASE],
    speak: [WALK, BASE],
    sleep: [BASE],
    react: [WALK],
    rocket: [ROCKET_ROWS],
};

const FRAME_DURATION: Record<MascotState, number> = {
    idle: 700,
    walk: 150,
    run: 90,
    jump: 320,
    climb: 170,
    fall: 420,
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
    rows.forEach(([row, color], y) => {
        if (!color) return;
        context.fillStyle = color;
        for (let x = 0; x < row.length; x += 1) {
            if (row[x] === "." || row[x] === " ") continue;
            context.fillRect(
                Math.floor(x * scale),
                Math.floor(y * scale),
                Math.ceil(scale),
                Math.ceil(scale)
            );
        }
    });
}
