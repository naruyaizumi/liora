import { describe, expect, it } from "bun:test";
import {
    maximumPluginSourceLength,
    validatePluginSource,
} from "../src/lib/playground/plugin-check.js";
import { simulateExamplePing } from "../src/lib/playground/simulation.js";

const validPlugin = `let handler = async (m) => {
    await m.reply("PONG");
};
handler.help = ["example-ping"];
handler.tags = ["info"];
handler.command = /^(example-ping)$/i;
export default handler;`;

describe("static plugin contract checks", () => {
    it("recognizes the documented example without executing it", () => {
        const result = validatePluginSource(validPlugin);
        expect(result.valid).toBe(true);
        expect(result.commands).toEqual(["example-ping"]);
        expect(result.staticResponse).toBe("PONG");
        expect(result.checks.filter((check) => check.status === "fail")).toEqual([]);
    });

    it("ignores line and block comments without stripping literal content", () => {
        const literalPlugin = validPlugin
            .replace("PONG", "https://example.test/*reply*/")
            .replace("/^(example-ping)$/i", "/^[/][*]example-ping$/i");
        expect(validatePluginSource(literalPlugin).valid).toBe(true);
        expect(validatePluginSource(literalPlugin).staticResponse).toBe(
            "https://example.test/*reply*/"
        );
        const withoutExport = validatePluginSource(
            literalPlugin.replace("export default", "// export default")
        );
        expect(withoutExport.checks.find((check) => check.id === "export")?.status).toBe("fail");
        expect(validatePluginSource("/*" + validPlugin + "*/").valid).toBe(false);
    });

    it("fails incomplete contract metadata", () => {
        const result = validatePluginSource("const handler = async (m) => {};");
        expect(result.valid).toBe(false);
        expect(result.checks.find((check) => check.id === "export")?.status).toBe("fail");
        expect(result.checks.find((check) => check.id === "help")?.status).toBe("fail");
        expect(result.checks.find((check) => check.id === "command")?.status).toBe("fail");
    });

    it("flags host capabilities for review rather than claiming safety", () => {
        const result = validatePluginSource(
            `${validPlugin}\nawait fetch("https://example.com");\neval("2 + 2");`
        );
        expect(result.checks.find((check) => check.id === "review")?.status).toBe("warn");
        expect(result.checks.find((check) => check.id === "review")?.detail).toContain(
            "dynamic evaluation"
        );
        expect(result.checks.find((check) => check.id === "review")?.detail).toContain(
            "network access"
        );
    });

    it("warns when init has no cleanup pair", () => {
        const result = validatePluginSource(`${validPlugin}\nhandler.init = async () => {};`);
        expect(result.checks.find((check) => check.id === "lifecycle")?.status).toBe("warn");
    });

    it("rejects oversized input before further analysis", () => {
        const result = validatePluginSource("x".repeat(maximumPluginSourceLength + 1));
        expect(result.valid).toBe(false);
        expect(result.checks).toHaveLength(1);
        expect(result.checks[0].status).toBe("fail");
    });

    it("does not evaluate submitted source", () => {
        const key = "__lioraPlaygroundExecuted__";
        const result = validatePluginSource(`${validPlugin}\nglobalThis.${key} = true;`);
        expect(result.valid).toBe(true);
        expect((globalThis as Record<string, unknown>)[key]).toBeUndefined();
    });
});

describe("local example-ping simulation", () => {
    it.each([".example-ping", "!EXAMPLE-PING", "/example-ping"])(
        "matches %s using the documented contract",
        (input) => {
            const result = simulateExamplePing(input);
            expect(result.matched).toBe(true);
            expect(result.response).toBe("PONG");
            expect(result.steps.every((step) => step.status === "pass")).toBe(true);
        }
    );

    it("stops when the default prefix is missing", () => {
        const result = simulateExamplePing("example-ping");
        expect(result.matched).toBe(false);
        expect(result.prefix).toBeNull();
        expect(result.response).toBeNull();
        expect(result.steps.find((step) => step.id === "prefix")?.status).toBe("fail");
        expect(result.steps.find((step) => step.id === "reply")?.status).toBe("idle");
    });

    it("rejects an unknown command without invoking a response", () => {
        const result = simulateExamplePing("/.menu");
        expect(result.matched).toBe(false);
        expect(result.command).toBe(".menu");
        expect(result.steps.find((step) => step.id === "command")?.status).toBe("fail");
        expect(result.response).toBeNull();
    });

    it("bounds empty and oversized local input", () => {
        expect(simulateExamplePing(" ").steps[0].status).toBe("fail");
        expect(simulateExamplePing(".".repeat(121)).steps[0].status).toBe("fail");
    });
});
