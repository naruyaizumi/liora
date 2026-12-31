module.exports = {
    forbidden: [
        { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
        {
            name: "not-to-unresolvable",
            severity: "error",
            from: {},
            to: { couldNotResolve: true, pathNot: "webhook" },
        },
        {
            name: "lib-not-to-plugins",
            severity: "error",
            from: { path: "^src/lib" },
            to: { path: "^src/plugins" },
        },
        {
            name: "src-not-to-tooling",
            severity: "error",
            from: { path: "^src" },
            to: { path: "^(tests|scripts)" },
        },
        {
            name: "src-not-to-dev-dependency",
            severity: "error",
            from: { path: "^src" },
            to: { dependencyTypes: ["npm-dev"] },
        },
    ],
    options: {
        doNotFollow: { path: "node_modules" },
        enhancedResolveOptions: {
            conditionNames: ["import", "node", "default"],
            exportsFields: ["exports"],
        },
    },
};
