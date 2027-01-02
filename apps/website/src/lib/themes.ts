export interface ThemeDefinition {
    id: string;
    label: string;
    kind: "day" | "night" | "seasonal" | "fantasy";
    /** Approximate theme-color meta value for the browser UI chrome. */
    chrome: string;
    /** Short mood note shown in the picker. */
    note: string;
}

export const AUTO_THEME = "auto";

export const themes: ThemeDefinition[] = [
    { id: AUTO_THEME, label: "Auto · time of day", kind: "day", chrome: "#f5f0e4", note: "Follows your local sun: dawn to night." },
    { id: "dawn", label: "Dawn", kind: "day", chrome: "#e8b4c8", note: "Soft rose and violet before sunrise." },
    { id: "morning", label: "Morning", kind: "day", chrome: "#cfe8f5", note: "Fresh light over green hills." },
    { id: "noon", label: "Noon", kind: "day", chrome: "#a8d8f0", note: "Bright midday sky and fields." },
    { id: "afternoon", label: "Afternoon", kind: "day", chrome: "#f0d9a0", note: "Warm gold over the valley." },
    { id: "golden", label: "Golden hour", kind: "day", chrome: "#f0b060", note: "Amber light on the castle road." },
    { id: "sunset", label: "Sunset", kind: "night", chrome: "#c85a3c", note: "Ember clouds at day's end." },
    { id: "evening", label: "Evening", kind: "night", chrome: "#2a4a6b", note: "Lanterns lit in the old town." },
    { id: "night", label: "Night", kind: "night", chrome: "#101c3a", note: "Moonlight and fireflies." },
    { id: "autumn-day", label: "Autumn day", kind: "seasonal", chrome: "#e8a860", note: "Copper leaves and harvest light." },
    { id: "autumn-night", label: "Autumn night", kind: "seasonal", chrome: "#4a3040", note: "Ember skies over a harvest moon." },
    { id: "snow", label: "Snowfall", kind: "seasonal", chrome: "#dfe9f5", note: "Winter snow over the little city." },
    { id: "rain", label: "Rain storm", kind: "seasonal", chrome: "#2c3a4a", note: "Rain on the rooftops, windows lit." },
    { id: "medieval", label: "Pixel fantasy medieval", kind: "fantasy", chrome: "#2e2438", note: "Parchment, ink, and torchlight." },
];

export const themeIds = themes.map((theme) => theme.id);

export function isThemeId(value: unknown): value is string {
    return typeof value === "string" && themeIds.includes(value);
}

export function getTheme(id: string): ThemeDefinition {
    return themes.find((theme) => theme.id === id) ?? themes[0];
}

/**
 * Maps a local hour (0–23) to a time-of-day theme, matching the reference
 * scenes: dawn, morning, noon, afternoon, golden hour, sunset, evening, night.
 */
export function themeForHour(hour: number): string {
    const h = ((hour % 24) + 24) % 24;
    if (h >= 5 && h < 7) return "dawn";
    if (h >= 7 && h < 11) return "morning";
    if (h >= 11 && h < 14) return "noon";
    if (h >= 14 && h < 17) return "afternoon";
    if (h >= 17 && h < 19) return "golden";
    if (h >= 19 && h < 20.5) return "sunset";
    if (h >= 20.5 && h < 22) return "evening";
    return "night";
}

export function resolveTheme(saved: string | null, date = new Date()): string {
    if (saved && isThemeId(saved) && saved !== AUTO_THEME) return saved;
    return themeForHour(date.getHours() + date.getMinutes() / 60);
}
