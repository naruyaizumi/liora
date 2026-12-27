/**
 * @file Plugin loading, reload and cleanup
 * @module core/plugins
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { readdir, stat } from "node:fs/promises";
import { join, relative, normalize } from "node:path";
import { pathToFileURL } from "node:url";

export async function getAllPlugins(dir) {
    const results = [];

    try {
        const files = await readdir(dir);

        for (const file of files) {
            const filepath = join(dir, file);

            try {
                const stats = await stat(filepath);

                if (stats.isDirectory()) {
                    const nested = await getAllPlugins(filepath);
                    results.push(...nested);
                } else if (file.endsWith(".js")) {
                    results.push(filepath);
                }
            } catch (e) {
                global.logger?.warn({ file: filepath, error: e.message }, "Plugin path skipped");
            }
        }
    } catch (e) {
        global.logger?.error({ dir, error: e.message }, "Plugin folder unreadable");
    }

    return results;
}

let pluginQueue = Promise.resolve();

const serialized = (task) => {
    const run = pluginQueue.then(task);
    pluginQueue = run.then(
        () => {},
        () => {}
    );
    return run;
};

const cleanupPlugin = async (name, plugin) => {
    if (typeof plugin?.cleanup !== "function") return;
    try {
        await plugin.cleanup();
    } catch (e) {
        global.logger?.warn({ file: name, error: e?.message }, "Plugin cleanup failed");
    }
};

export const loadPlugins = (pluginFolder) => serialized(() => loadAll(pluginFolder));

export const cleanupPlugins = () =>
    serialized(async () => {
        for (const [name, plugin] of Object.entries(global.plugins || {})) {
            await cleanupPlugin(name, plugin);
        }
    });

async function loadAll(pluginFolder) {
    let success = 0,
        failed = 0;

    const oldPlugins = global.plugins || {};
    for (const [name, plugin] of Object.entries(oldPlugins)) {
        await cleanupPlugin(name, plugin);
    }

    global.plugins = {};

    const files = await getAllPlugins(pluginFolder);

    for (const filepath of files) {
        const filename = normalize(relative(pluginFolder, filepath)).replace(/\\/g, "/");

        try {
            const module = await import(`${pathToFileURL(filepath).href}?init=${Date.now()}`);

            if (typeof module.default?.init === "function") {
                await module.default.init();
            } else if (typeof module.init === "function") {
                await module.init();
            }

            global.plugins[filename] = module.default || module;
            success++;
        } catch (e) {
            global.logger?.error({ file: filename, error: e.message }, "Plugin failed to load");
            delete global.plugins[filename];
            failed++;
        }
    }

    global.logger?.info({ success, failed }, "Plugins loaded");

    return { success, failed };
}

export const reloadSinglePlugin = (filepath, pluginFolder) =>
    serialized(() => reloadOne(filepath, pluginFolder));

async function reloadOne(filepath, pluginFolder) {
    const filename = normalize(relative(pluginFolder, filepath)).replace(/\\/g, "/");

    try {
        const module = await import(`${pathToFileURL(filepath).href}?reload=${Date.now()}`);

        await cleanupPlugin(filename, global.plugins[filename]);

        if (typeof module.default?.init === "function") {
            await module.default.init();
        } else if (typeof module.init === "function") {
            await module.init();
        }

        global.plugins[filename] = module.default || module;
        return true;
    } catch (e) {
        global.logger?.error({ file: filename, error: e?.message }, "Plugin reload failed");
        return false;
    }
}

export async function reloadAllPlugins(pluginFolder) {
    return loadPlugins(pluginFolder);
}
