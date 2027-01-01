export const mascotStates = [
    "idle",
    "walk",
    "run",
    "jump",
    "climb",
    "fall",
    "celebrate",
    "think",
    "speak",
    "sleep",
    "react",
    "rocket",
] as const;

export type MascotState = (typeof mascotStates)[number];

export type MascotEventType =
    | "walk"
    | "run"
    | "climb"
    | "fall"
    | "pointer"
    | "activate"
    | "think"
    | "speak"
    | "idle"
    | "top"
    | "bottom"
    | "hide"
    | "show"
    | "rocket"
    | "reset";

export interface MascotEvent {
    type: MascotEventType;
}

export interface SpriteFrame {
    state: MascotState;
    index: number;
    duration: number;
    loop: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface SpriteAtlas {
    name: string;
    image: string;
    frameWidth: number;
    frameHeight: number;
    atlasWidth: number;
    atlasHeight: number;
    frames: SpriteFrame[];
}
