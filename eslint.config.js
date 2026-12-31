import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
    { ignores: ["node_modules/", "coverage/", "**/.astro/", "**/dist/", "website/**/*.ts"] },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ["**/*.{js,mjs,cjs}"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: { ...globals.node },
        },
        rules: { "no-control-regex": "off" },
    },
    {
        files: ["**/*.ts"],
        languageOptions: {
            globals: { ...globals.node },
        },
        rules: { "no-control-regex": "off" },
    },
    { files: ["**/*.cjs"], languageOptions: { sourceType: "commonjs" } },
];
