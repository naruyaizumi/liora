<a id="top"></a>

# Plugin development

<div align="center">

[![EN](../.github/assets/badge-lang-en.svg)](PLUGINS.md)
[![ID](../.github/assets/badge-lang-id.svg)](PLUGINS.id.md)

</div>

<img src="../.github/assets/readme-signal.svg" alt="" width="100%">

Liora loads JavaScript ES modules recursively from `apps/bot/src/plugins/`. Each plugin contributes a default-exported handler and optional metadata, lifecycle hooks, and event hooks.

## Layout

Current categories are:

```text
apps/bot/src/plugins/
├── downloader/
├── group/
├── info/
├── maker/
├── owner/
└── tool/
```

The loader includes every `.ts` file below these directories. The key stored in `global.plugins` is the path relative to `apps/bot/src/plugins/`, using `/` separators. There is no `ai` category or `#lib/api` plugin namespace in the current tree.

## Handler contract

A normal command plugin default-exports an async function. The handler is called with the socket as `this` and a context object as its second argument:

```javascript
let handler = async (m, ctx) => {
    await m.reply("Example response");
};

handler.help = ["example"];
handler.tags = ["info"];
handler.command = /^(example)$/i;

export default handler;
```

Important context fields include:

| Field | Meaning |
| --- | --- |
| `sock` | The Baileys socket with Liora's helpers. |
| `args` | Arguments after the command name. |
| `text` | Text after the command name. |
| `noPrefix` | Message text after the matched prefix. |
| `usedPrefix`, `command`, `match` | Prefix and command matching details. |
| `participants`, `groupMetadata`, `user`, `bot` | Group participant and identity information when available. |
| `isOwner`, `isRAdmin`, `isAdmin`, `isBotAdmin` | Computed permission states. |
| `chatUpdate`, `__dirname`, `__filename` | Event and plugin-path context. |

The message object is serialized by Liora and includes helpers such as `m.reply`, `m.download`, `m.saveTo`, `m.quoted`, `m.chat`, `m.sender`, and message-action methods. Use the actual methods provided by `apps/bot/src/lib/core/message/` rather than assuming Baileys' raw message shape.

### Metadata and permissions

| Property | Behavior |
| --- | --- |
| `help` | Array used by the menu to list command names. |
| `tags` | Array used for menu categories. |
| `command` | RegExp, string, or array matched against the command name. |
| `customPrefix` | Optional RegExp, string, or array used instead of the default prefix. |
| `owner` | Requires an owner. |
| `group` | Requires a group chat. |
| `admin` | Requires a group administrator. |
| `botAdmin` | Requires the bot to be a group administrator. |
| `disabled` | Skips the plugin when true. |
| `fail` | Optional custom permission-failure handler. |
| `all` | Optional async function called for messages before command matching. |
| `events` | Object mapping supported event names to async event hooks. |
| `init` | Optional initialization function; a named `init` export is also recognized by the loader. |
| `cleanup` | Optional async cleanup called before reload and during shutdown. |

There is no implemented `premium` permission in the current handler. Do not copy that property from older examples and assume it enforces access.

The default command prefixes are `.`, `!`, and `/`. A plugin can provide its own prefix through `customPrefix`.

### Event hooks

Event hooks have the signature:

```javascript
handler.events = {
    "messages.update": async (payload, { sock }) => {
        // Handle the event payload.
    },
};
```

The supported event list is defined in `apps/bot/src/lib/core/socket/events.ts`. Core event processing and the persistent store run separately; plugin hooks are forwarded after core handling. Keep hook work bounded and clean up any resources you create.

### Lifecycle

The plugin loader:

1. Recursively discovers `.js` files.
2. Imports each module with a cache-busting query during load/reload.
3. Calls `init` when provided.
4. Stores the default export, or the module namespace when there is no default.
5. Calls `cleanup` for old plugins before a full reload and during shutdown.

Reloads are serialized. Release timers, listeners, child processes, and temporary resources in `cleanup` so reloads do not accumulate them.

## Simple examples

### Information command

```javascript
/**
 * @file Example information command
 * @module plugins/info/example
 * @license Apache-2.0
 * @author Your Name
 */

let handler = async (m) => {
    await m.reply("PONG");
};

handler.help = ["example-ping"];
handler.tags = ["info"];
handler.command = /^(example-ping)$/i;

export default handler;
```

### Group-admin command

```javascript
let handler = async (m, { sock, text }) => {
    if (!text) return m.reply("Provide a value");
    await sock.sendMessage(m.chat, { text: `Received: ${text}` });
};

handler.help = ["example-admin"];
handler.tags = ["group"];
handler.command = /^(example-admin)$/i;
handler.group = true;
handler.admin = true;
handler.botAdmin = true;

export default handler;
```

Use `owner: true` instead when only configured owners may run a command. Permission checks are performed by the handler before the plugin function is invoked.

## Subcommand plugins

Use `subcommandPlugin` from `#lib/subcommand.js` for a command with named subcommands:

```javascript
import { subcommandPlugin } from "#lib/subcommand.js";

const commands = [
    {
        names: ["show"],
        usage: "<value>",
        need: "member",
        run: async ({ m, value }) => {
            await m.reply(value || "Provide a value");
        },
    },
];

export default subcommandPlugin("Example Commands", commands, {
    help: ["example"],
    tags: ["tool"],
    command: /^(example)$/i,
});
```

The `need` values are `owner`, `member`, `admin`, `manage`, and `any`. They map to owner, group, admin, bot-admin, and combined permission checks. The `run` function receives the plugin context plus `m` and the remaining `value` text.

## Owner-only file management

The `.file` command (alias `.f`) is owner-only and provides:

| Command | Purpose |
| --- | --- |
| `.file s <path>` | Save replied code or media to a path. |
| `.file d <path>` | Delete a file. |
| `.file g <path>[:from-to]` | Preview a text file, optionally limited to lines. |
| `.file gd <path>` | Send a file as a document. |
| `.file r` | Reload all plugins and the message handler. |

Paths are resolved relative to the process working directory. This command can read, write, and delete files with the bot process's privileges. It is not a safe sandbox and must only be exposed to trusted owners.

The previous generic command names such as `.savefile`, `.gf`, `.df`, `.reload`, and `.rl` are not implemented by the current plugins. Use `.file` and its documented subcommands, or send `SIGHUP` to the process for a plugin reload where your service manager supports it.

## Owner evaluation and shell execution

Two owner-only plugins provide direct execution:

- `=> ` evaluates JavaScript in the bot process.
- `$ ` executes a shell command through `bash`.

Both check the computed owner identity. Their blocked-command list is not a security boundary. These features can access credentials, files, network resources, and the host; do not expose them to untrusted users or treat them as sandboxed functionality.

## External capabilities

- Downloader plugins call third-party APIs. Their availability and response formats can change independently of Liora.
- Upload plugins send files to external providers. Provider terms, retention, and privacy policies apply to your content.
- Call features use `baileys-voip` and are experimental. `CALLS_ENABLED=false` is the default; enabling them requires additional validation on a controlled account.
- Media conversion requires FFmpeg and uses bounded workspaces and job limits.

See [API.md](API.md) for the actual helper interfaces and [INSTALLATION.md](INSTALLATION.md) for configuration and operation.

## Testing plugins

Use Bun's test runner (`bun:test`) with the repository's stubbed socket and temporary database helpers. Do not use a live account or live `apps/bot/src/database/` files for routine tests. Live testing on a real number requires maintainer approval and should use a spare account.

```bash
bun run check
bun run lint
bun run test
```

Label any additional manual or live validation explicitly in the pull request.

<p align="center">
  <a href="#top"><img src="../.github/assets/badge-back-to-top.svg" alt="Back to top"></a>
  <a href="PLUGINS.md"><img src="../.github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="PLUGINS.id.md"><img src="../.github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="../.github/assets/readme-footer.svg" alt="Animated Liora footer" width="100%">
