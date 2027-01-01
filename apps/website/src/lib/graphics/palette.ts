export interface Rgb {
    r: number;
    g: number;
    b: number;
}

export interface PixelPalette {
    id: string;
    name: string;
    sky: string[];
    ground: string[];
    water: string[];
    outline: string;
    signal: string;
    amber: string;
    mint: string;
    paper: string;
}

export const pixelPalettes: PixelPalette[] = [
    {
        id: "signal",
        name: "Signal night",
        sky: ["#080d14", "#0b0f17", "#111927", "#162234", "#1d2d42", "#38506b"],
        ground: ["#111927", "#1d2d42", "#38506b", "#91a2b8"],
        water: ["#075f7f", "#087f9c", "#64d8ff", "#a5e8ff"],
        outline: "#080d14",
        signal: "#64d8ff",
        amber: "#ffc857",
        mint: "#5ee0a0",
        paper: "#f4ebd8",
    },
    {
        id: "sunset",
        name: "Amber cartridge",
        sky: ["#172033", "#3c3046", "#7b4650", "#c86b4c", "#ffc857", "#f4ebd8"],
        ground: ["#3c3046", "#7b4650", "#c86b4c", "#ffc857"],
        water: ["#3c3046", "#075f7f", "#087f9c", "#64d8ff"],
        outline: "#172033",
        signal: "#64d8ff",
        amber: "#ffc857",
        mint: "#5ee0a0",
        paper: "#f4ebd8",
    },
    {
        id: "mono",
        name: "Paper mono",
        sky: ["#172033", "#45566b", "#71858d", "#b8b9ac", "#e7dfcf", "#fffaf0"],
        ground: ["#172033", "#45566b", "#71858d", "#b8b9ac"],
        water: ["#45566b", "#71858d", "#b8b9ac", "#fffaf0"],
        outline: "#172033",
        signal: "#fffaf0",
        amber: "#b8b9ac",
        mint: "#e7dfcf",
        paper: "#fffaf0",
    },
];

export function getPalette(id: string): PixelPalette {
    return pixelPalettes.find((palette) => palette.id === id) ?? pixelPalettes[0];
}

export function hexToRgb(hex: string): Rgb {
    const value = hex.replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(value)) throw new Error("Invalid six-digit hex color");
    return {
        r: Number.parseInt(value.slice(0, 2), 16),
        g: Number.parseInt(value.slice(2, 4), 16),
        b: Number.parseInt(value.slice(4, 6), 16),
    };
}

export function rgbToHex(color: Rgb): string {
    const channel = (value: number) =>
        Math.max(0, Math.min(255, Math.round(value)))
            .toString(16)
            .padStart(2, "0");
    return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}

export function colorDistance(a: Rgb, b: Rgb): number {
    return (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2;
}

export function nearestPaletteIndex(color: Rgb, palette: Rgb[]): number {
    let index = 0;
    let distance = Number.POSITIVE_INFINITY;
    palette.forEach((candidate, candidateIndex) => {
        const next = colorDistance(color, candidate);
        if (next < distance) {
            distance = next;
            index = candidateIndex;
        }
    });
    return index;
}
