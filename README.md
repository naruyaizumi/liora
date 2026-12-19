<div align="center">

<!-- Wave Header -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=6,11,20&height=200&section=header&text=Liora%20Bot&fontSize=80&fontAlignY=35&animation=twinkling&fontColor=fff&desc=WhatsApp%20Bot%20Framework&descAlignY=55&descSize=18" width="100%" />

![Liora Banner](https://files.catbox.moe/3xv7p0.png)

_🌸 Liora_

**A WhatsApp bot built with Baileys and JavaScript**

<p align="center">
  <a href="https://nodejs.org/">
    <img src="https://img.shields.io/badge/Node.js-Runtime-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-Apache%202.0-blue?style=for-the-badge&logo=apache&logoColor=white" alt="license">
  </a>
  <a href="https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules">
    <img src="https://img.shields.io/badge/ESM-Modules-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="esm">
  </a>
  <a href="https://www.sqlite.org/index.html">
    <img src="https://img.shields.io/badge/SQLite-Database-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="sqlite">
  </a>
</p>

</div>

Built with JavaScript • Powered by Node.js • Connected through Baileys

---

## 🌸 Overview

Liora is an open-source WhatsApp bot project built with JavaScript and [Baileys](https://github.com/WhiskeySockets/Baileys). It uses a plugin-oriented structure to organize commands and features, with SQLite used by parts of the application for local data storage.

The project is intended for developers who want to run, explore, and customize a WhatsApp bot. Features and behavior may change between versions, so check the documentation and source code for the version you are using.

## ✨ Features

The repository includes a plugin-based command system, bot configuration, SQLite-backed storage, logging configuration, and deployment scripts for Linux and systemd.

Liora uses Baileys for WhatsApp connectivity, including its built-in authentication state implementation. Authentication data is still stored in SQLite. For Baileys APIs and WhatsApp-related behavior, refer to the [Baileys documentation](https://github.com/WhiskeySockets/Baileys) rather than duplicating its documentation here.

## ⚙️ Requirements

- A Linux environment for the automated installer.
- Git and the system packages required by the features you use.
- Node.js version compatible with the `engines.node` field in [`package.json`](package.json).
- A package manager of your choice: npm, Yarn, or pnpm.
- A WhatsApp account for linking the bot.

Install a compatible Node.js release and make sure `node` is available in `PATH`. You can use npm, Yarn, or pnpm to install dependencies and run the project.

## 🚀 Quick Start

### Install dependencies manually

Choose the package manager you normally use:

```bash
npm install
# or
yarn install
# or
pnpm install
```

Use the matching package manager for subsequent installs and scripts so its lockfile stays consistent.

### Automated installation

On a supported Linux distribution, run:

```bash
curl -fsSL https://raw.githubusercontent.com/naruyaizumi/liora/main/install.sh | bash
```

The installer may request root privileges to install system packages and configure a systemd service.

### After installation

```bash
bot config   # Review or update bot configuration
bot start    # Start the bot
bot log      # View service logs
bot status   # Check service status
```

Available commands can be listed with:

```bash
bot
```

For manual setup and additional details, see [INSTALLATION.md](.github/INSTALLATION.md).

## ⚙️ Configuration

The installer creates a `.env` file in the Liora working directory. The following is an example of the configuration format:

```dotenv
# Staff Configuration
OWNERS=["1234567890"]

# Pairing Configuration
PAIRING_NUMBER=1234567890
PAIRING_CODE=CUMICUMI

# Bot Metadata
WATERMARK=Liora
AUTHOR=Naruya Izumi
STICKPACK=Liora
STICKAUTH=Naruya Izumi
THUMBNAIL_URL=https://example.com/thumbnail.jpg

# Bot Behavior
SELF=false

# Logger Configuration
LOG_LEVEL=info
LOG_PRETTY=true
LOG_COLORIZE=true
LOG_TIME_FORMAT=HH:MM
LOG_IGNORE=pid,hostname
BAILEYS_LOG_LEVEL=silent
```

Use the configuration names and formats expected by the version of Liora you have installed. If you update from an older release, review the configuration changes before restarting the bot.

### Configuration notes

- `OWNERS` is a JSON array. Use the identifier format expected by the current owner-checking implementation; in versions using WhatsApp LIDs, configure LIDs rather than assuming a phone number is interchangeable.
- `PAIRING_NUMBER` uses the international phone number format without `+` or spaces.
- `PAIRING_CODE` is the code used during device linking. Follow the requirements shown by the running application.
- `SELF=true` restricts command usage according to the bot's owner checks. The exact behavior depends on the current implementation.

### Pairing your WhatsApp account

1. Start Liora using `bot start` or the configured start command.
2. Open WhatsApp on your phone.
3. Go to **Linked Devices** and choose **Link a Device**.
4. Follow the pairing instructions shown by Liora.
5. Check the service logs if pairing does not complete.

## 🎮 Usage

### Command prefixes

The bot's command parser may accept prefixes configured by the current source. Common examples shown by the project include:

```text
.menu
!menu
/menu
```

### Built-in commands

| Command | Description |
| --- | --- |
| `.menu` / `.help` | Display the command menu |
| `.ping` | Check bot response latency |

The available commands depend on the plugins present in the installed version.

## 🔌 Plugin System

Liora organizes command handlers in `src/plugins/`. The following is an illustrative view of the directory organization:

```text
src/plugins/
├── info/        # Information commands
├── owner/       # Owner-related commands
├── group/       # Group-related commands
├── downloader/  # Download-related commands
├── ai/          # AI-related commands
└── tool/        # Utility commands
```

Actual directories and plugin names may differ between revisions.

### Basic plugin example

Create a JavaScript file inside an appropriate plugin directory. For example:

```javascript
/**
 * @file Ping command handler
 * @module plugins/info/ping
 * @license Apache-2.0
 * @author Naruya Izumi
 */

let handler = async (m, { sock }) => {
    const start = performance.now();

    const msg = await sock.sendMessage(m.chat, {
        text: "⏱️ Checking..."
    });

    const elapsed = (performance.now() - start).toFixed(0);

    await sock.sendMessage(m.chat, {
        text: `🏓 Pong! ${elapsed} ms`,
        edit: msg.key
    });
};

handler.help = ["ping"];
handler.tags = ["info"];
handler.command = /^(ping)$/i;

export default handler;
```

This example follows the handler shape used by the project. Adapt it to the APIs and conventions of the version you are developing against.

### Common plugin properties

The project uses handler properties such as:

- `handler.help` — command names shown in help output.
- `handler.tags` — category labels.
- `handler.command` — regular expression used to match commands.
- `handler.owner` — owner restriction, where implemented.
- `handler.premium` — premium restriction, where implemented.
- `handler.group` — group-chat restriction, where implemented.
- `handler.admin` — group-admin restriction, where implemented.

See the source and [PLUGINS.md](.github/PLUGINS.md) for the current plugin conventions.

### More documentation

- [PLUGINS.md](.github/PLUGINS.md) — plugin development notes.
- [API.md](.github/API.md) — project utilities and API notes.

## 🚀 Running in production

### systemd

The automated installer can create a systemd unit at:

```text
/etc/systemd/system/liora.service
```

Useful commands:

```bash
sudo systemctl start liora
sudo systemctl stop liora
sudo systemctl restart liora
sudo systemctl status liora
sudo journalctl -u liora -f
```

### Pterodactyl

Use the package start script as the server startup command. The command depends on the package manager you use:

```bash
npm start
# or
yarn start
# or
pnpm start
```

Make sure the selected container image provides a compatible Node.js runtime. Configure environment variables through the panel or the project's `.env` file, according to your deployment setup.

Other process managers can be used, but their configuration is not maintained by the automated installer.

## 📚 Documentation

- [INSTALLATION.md](.github/INSTALLATION.md) — installation instructions.
- [PLUGINS.md](.github/PLUGINS.md) — plugin development.
- [API.md](.github/API.md) — API utilities and helpers.
- [CONTRIBUTING.md](.github/CONTRIBUTING.md) — contribution guidelines.
- [SECURITY.md](.github/SECURITY.md) — security policy.
- [CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md) — community guidelines.

## 🤝 Contributing

Contributions, bug reports, and suggestions are welcome.

Please read the [Contributing Guidelines](.github/CONTRIBUTING.md) before opening a pull request.

## 💬 Community

### WhatsApp Group

[![Join Group](https://img.shields.io/badge/Join-Group-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://chat.whatsapp.com/FtMSX1EsGHTJeynu8QmjpG)

### Baileys Community

[![Join Discord](https://img.shields.io/badge/Join-Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/baileys)

## 🔒 Security

To report a security vulnerability, follow the instructions in [SECURITY.md](.github/SECURITY.md).

Please do not disclose exploitable security issues through public GitHub issues.

## 📄 License

Liora is licensed under the **Apache License 2.0**. See [LICENSE](LICENSE) for the full license text.

Keep applicable copyright and license notices when redistributing the project.

## 💖 Acknowledgments

Liora is built on open-source software and community work.

Core technologies:

- [Node.js](https://nodejs.org/)
- [Baileys](https://github.com/WhiskeySockets/Baileys)
- [JavaScript](https://www.javascript.com/)
- [SQLite](https://www.sqlite.org/)

Thanks to the contributors, issue reporters, and users who help improve the project.

---

<div align="center">

Maintained by the Liora community  
© 2024–2026 [Naruya Izumi](https://github.com/naruyaizumi)

<img src="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=6,11,20&height=120&section=footer&text=Thank%20You!&fontSize=40&fontColor=ffffff&animation=twinkling&fontAlignY=75" width="100%" alt="Footer"/>

</div>
