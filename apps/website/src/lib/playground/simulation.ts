import type { PluginCheckStatus } from "./plugin-check.js";

export interface SimulationStep {
    id: string;
    title: string;
    detail: string;
    status: PluginCheckStatus | "idle";
}

export interface MessageSimulation {
    matched: boolean;
    prefix: string | null;
    command: string;
    response: string | null;
    steps: SimulationStep[];
}

export const defaultCommandPrefixes = [".", "!", "/"] as const;
export const exampleCommandPattern = /^(example-ping)$/i;

export function simulateExamplePing(value: string): MessageSimulation {
    const input = value.trim();
    const prefix = defaultCommandPrefixes.find((candidate) => input.startsWith(candidate)) ?? null;
    const command = prefix ? input.slice(prefix.length) : input;
    const validLength = input.length > 0 && input.length <= 120;
    const prefixMatch = prefix !== null;
    const commandMatch = validLength && prefixMatch && exampleCommandPattern.test(command);
    const steps: SimulationStep[] = [
        {
            id: "input",
            title: "Local input received",
            detail: validLength
                ? `${input.length} characters accepted by the demonstration.`
                : "Enter between 1 and 120 characters.",
            status: validLength ? "pass" : "fail",
        },
        {
            id: "prefix",
            title: "Default prefix check",
            detail: prefixMatch
                ? `Matched the “${prefix}” prefix.`
                : "Expected one of the documented prefixes: . ! /",
            status: prefixMatch ? "pass" : "fail",
        },
        {
            id: "command",
            title: "Command expression",
            detail: commandMatch
                ? "The command matches /^(example-ping)$/i."
                : `“${command || "(empty)"}” does not match the example expression.`,
            status: commandMatch ? "pass" : validLength && prefixMatch ? "fail" : "idle",
        },
        {
            id: "reply",
            title: "Literal handler response",
            detail: commandMatch
                ? 'The documented example calls m.reply("PONG").'
                : "The example handler is not invoked in this local model.",
            status: commandMatch ? "pass" : "idle",
        },
    ];
    return {
        matched: commandMatch,
        prefix,
        command,
        response: commandMatch ? "PONG" : null,
        steps,
    };
}
