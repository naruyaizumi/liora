/**
 * @file Plugin loading, reload and cleanup
 * @module core/plugins
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { readdir, stat } from "node:fs/promises";
import { join, relative, normalize } from "node:path";
import type { PluginModule, PluginRegistry } from "../../types/index.ts";

export async function getAllPlugins(dir: string): Promise<string[]> {
    const results: string[] = [];

    try {
        const files = await readdir(dir);

        for (const file of files) {
            const filepath = join(dir, file);

            try {
                const stats = await stat(filepath);

                if (stats.isDirectory()) {
                    const nested = await getAllPlugins(filepath);
                    results.push(...nested);
                } else if (file.endsWith(".ts")) {
                    results.push(filepath);
                }
            } catch (e) {
                global.logger?.warn(
                    { file: filepath, error: (e as Error).message },
                    "Plugin path skipped"
                );
            }
        }
    } catch (e) {
        global.logger?.error({ dir, error: (e as Error).message }, "Plugin folder unreadable");
    }

    return results;
}

let pluginQueue: Promise<unknown> = Promise.resolve();

const serialized = <T>(task: () => Promise<T>): Promise<T> => {
    const run = pluginQueue.then(task);
    pluginQueue = run.then(
        () => {},
        () => {}
    );
    return run;
};

const cleanupPlugin = async (name: string, plugin: PluginModule | undefined): Promise<void> => {
    if (typeof plugin?.cleanup !== "function") return;
    try {
        await plugin.cleanup();
    } catch (e) {
        global.logger?.warn({ file: name, error: (e as Error)?.message }, "Plugin cleanup failed");
    }
};

export const loadPlugins = (pluginFolder: string) => serialized(() => loadAll(pluginFolder));

export const cleanupPlugins = () =>
    serialized(async () => {
        const plugins: PluginRegistry = global.plugins || {};
        for (const [name, plugin] of Object.entries(plugins)) {
            await cleanupPlugin(name, plugin);
        }
    });

async function loadAll(pluginFolder: string): Promise<{ success: number; failed: number }> {
    let success = 0,
        failed = 0;

    const oldPlugins: PluginRegistry = global.plugins || {};
    for (const [name, plugin] of Object.entries(oldPlugins)) {
        await cleanupPlugin(name, plugin);
    }

    const registry: PluginRegistry = {};
    global.plugins = registry;

    const files = await getAllPlugins(pluginFolder);

    for (const filepath of files) {
        const filename = normalize(relative(pluginFolder, filepath)).replace(/\\/g, "/");

        try {
            const module = (await import(
                `${Bun.pathToFileURL(filepath).href}?init=${Date.now()}`
            )) as {
                default?: PluginModule;
                init?: () => Promise<void> | void;
            };

            if (typeof module.default?.init === "function") {
                await module.default.init();
            } else if (typeof module.init === "function") {
                await module.init();
            }

            registry[filename] = module.default || (module as unknown as PluginModule);
            success++;
        } catch (e) {
            global.logger?.error(
                { file: filename, error: (e as Error).message },
                "Plugin failed to load"
            );
            delete registry[filename];
            failed++;
        }
    }

    global.logger?.info({ success, failed }, "Plugins loaded");

    return { success, failed };
}

export const reloadSinglePlugin = (filepath: string, pluginFolder: string) =>
    serialized(() => reloadOne(filepath, pluginFolder));

async function reloadOne(filepath: string, pluginFolder: string): Promise<boolean> {
    const filename = normalize(relative(pluginFolder, filepath)).replace(/\\/g, "/");
    const registry: PluginRegistry = global.plugins || {};

    try {
        const module = (await import(
            `${Bun.pathToFileURL(filepath).href}?reload=${Date.now()}`
        )) as {
            default?: PluginModule;
            init?: () => Promise<void> | void;
        };

        await cleanupPlugin(filename, registry[filename]);

        if (typeof module.default?.init === "function") {
            await module.default.init();
        } else if (typeof module.init === "function") {
            await module.init();
        }

        registry[filename] = module.default || (module as unknown as PluginModule);
        return true;
    } catch (e) {
        global.logger?.error(
            { file: filename, error: (e as Error)?.message },
            "Plugin reload failed"
        );
        return false;
    }
}

export async function reloadAllPlugins(pluginFolder: string) {
    return loadPlugins(pluginFolder);
}
