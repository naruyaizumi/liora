import js from "@eslint/js";
import globals from "globals";
export default [
    { ignores: ["node_modules/", "coverage/"] },
    js.configs.recommended,
    {
        files: ["**/*.{js,mjs,cjs}"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: { ...globals.node },
        },
        rules: { "no-control-regex": "off" },
    },
    { files: ["**/*.cjs"], languageOptions: { sourceType: "commonjs" } },
];
