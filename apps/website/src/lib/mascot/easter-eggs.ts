export const easterEggs = [
    {
        id: "konami-signal",
        name: "Signal sequence",
        hint: "A classic sequence wakes the old cartridge.",
    },
    { id: "path-five", name: "Pathfinder", hint: "The Path mark remembers repeated visits." },
    { id: "lio-trio", name: "Three signals", hint: "Lio recognizes a persistent friend." },
    {
        id: "bottom-rocket",
        name: "Beyond the footer",
        hint: "The end of the page has one more departure.",
    },
    { id: "origin-pixel", name: "Origin pixel", hint: "Every route starts with a single input." },
    {
        id: "maintenance-crawlspace",
        name: "Maintenance crawlspace",
        hint: "Even the footer has an inspectable boundary.",
    },
] as const;

export type EasterEggId = (typeof easterEggs)[number]["id"];

export const konamiSequence = [
    "ArrowUp",
    "ArrowUp",
    "ArrowDown",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ArrowLeft",
    "ArrowRight",
    "b",
    "a",
] as const;

export class SequenceMatcher {
    private index = 0;
    private readonly fallback: number[];

    constructor(private readonly sequence: readonly string[]) {
        if (!sequence.length) throw new Error("A sequence matcher requires at least one input");
        this.fallback = Array.from({ length: sequence.length }, () => 0);
        let matched = 0;
        for (let index = 1; index < sequence.length; index += 1) {
            while (matched > 0 && sequence[index] !== sequence[matched])
                matched = this.fallback[matched - 1];
            if (sequence[index] === sequence[matched]) matched += 1;
            this.fallback[index] = matched;
        }
    }

    push(value: string): boolean {
        while (this.index > 0 && value !== this.sequence[this.index])
            this.index = this.fallback[this.index - 1];
        if (value === this.sequence[this.index]) this.index += 1;
        if (this.index < this.sequence.length) return false;
        this.index = 0;
        return true;
    }

    reset(): void {
        this.index = 0;
    }
}

export function readDiscoveries(storage: Storage | undefined): Set<EasterEggId> {
    if (!storage) return new Set();
    try {
        const value: unknown = JSON.parse(storage.getItem("liora-discoveries") ?? "[]");
        if (!Array.isArray(value)) return new Set();
        const ids = new Set(easterEggs.map((egg) => egg.id));
        return new Set(
            value.filter(
                (item): item is EasterEggId =>
                    typeof item === "string" && ids.has(item as EasterEggId)
            )
        );
    } catch {
        return new Set();
    }
}

export function recordDiscovery(storage: Storage | undefined, id: EasterEggId): Set<EasterEggId> {
    const discoveries = readDiscoveries(storage);
    discoveries.add(id);
    try {
        storage?.setItem("liora-discoveries", JSON.stringify([...discoveries]));
    } catch {
        return discoveries;
    }
    return discoveries;
}
