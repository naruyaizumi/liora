# 📦 Liora Installation Guide

Installation guide for setting up and running Liora WhatsApp Bot.

---

## 📋 Table of Contents

- [System Requirements](#system-requirements)
- [Automated Installation](#automated-installation)
- [Manual Installation](#manual-installation)
- [Platform-Specific Guides](#platform-specific-guides)
- [Post-Installation](#post-installation)
- [Troubleshooting](#troubleshooting)

---

## 💻 System Requirements

### Requirements

- **OS:** Linux, macOS, or Windows through WSL2.
- **Runtime:** Node.js version satisfying the `engines.node` requirement in `package.json`.
- **Storage:** Free space for source code, dependencies, and database files.
- **Network:** Internet access for dependency installation and WhatsApp connectivity.

Actual RAM and storage requirements depend on usage and the deployment environment. Make sure native build tools are available if any dependency requires them.

### Supported Deployment Environments

Liora can run in environments that provide a compatible Node.js runtime and support the project's dependencies, including:

- Linux VPS or server.
- macOS.
- Windows through WSL2.
- Pterodactyl Panel with a compatible Node.js egg or image.

The Docker configuration below is an example and may need adjustment for the selected image and package manager.

---

## 🚀 Automated Installation

### Linux

Run the installer:

```bash
curl -fsSL https://raw.githubusercontent.com/naruyaizumi/liora/main/install.sh | bash
```

The installer performs the steps implemented in the repository script, which may include environment checks, retrieving the source code, installing dependencies, configuring the application, and creating a service or CLI where supported.

> **Note:** Make sure Node.js and the package manager required by the installer version are available before running it. Check `install.sh` in the repository for the current prerequisites and installer behavior.

### Post-Installation Commands

If the installation provides the `bot` CLI, use these commands:

```bash
# Configure bot settings
bot config

# Start the bot
bot start

# View logs
bot log

# Check status
bot status

# Stop the bot
bot stop

# Restart the bot
bot restart
```

---

## 🛠️ Manual Installation

### Step 1: Install Node.js

Install Node.js from the official source or through a version manager of your choice.

Make sure the installed version satisfies the `engines.node` value in `package.json`.

Verify the installation:

```bash
node --version
npm --version
```

You can use npm, Yarn, or pnpm.

### Step 2: Clone Repository

```bash
# Using HTTPS
git clone https://github.com/naruyaizumi/liora.git

# Or using SSH
git clone git@github.com:naruyaizumi/liora.git

# Navigate to the project directory
cd liora
```

### Step 3: Install Dependencies

Choose a package manager:

```bash
# npm
npm install

# Yarn
yarn install

# pnpm
pnpm install
```

If the repository includes a lockfile, use the corresponding command to keep dependency resolution consistent:

```bash
# npm
npm ci

# Yarn
yarn install --frozen-lockfile

# pnpm
pnpm install --frozen-lockfile
```

Use one package manager consistently for an installation. Do not mix lockfiles from different package managers.

### Step 4: Environment Configuration

```bash
# Copy the example environment file
cp .env.example .env

# Edit the configuration
nano .env
```

Configure the values as needed:

```dotenv
# Owner Configuration
OWNERS=["YOUR_WHATSAPP_LID"]

# Bot Phone Number (without + or spaces)
PAIRING_NUMBER=628123456789

# Pairing Code (leave empty if generated automatically)
PAIRING_CODE=

# Bot Metadata
WATERMARK=Liora
AUTHOR=Your Name
THUMBNAIL_URL=https://your-image-url.com/image.jpg

# Logging
LOG_LEVEL=info
LOG_PRETTY=true
BAILEYS_LOG_LEVEL=silent
```

Use values in the format expected by the application. Do not share your `.env` file because it may contain private configuration or authentication-related information.

### Step 5: Run the Bot

Run the `start` script defined in `package.json`:

```bash
# npm
npm start

# Yarn
yarn start

# pnpm
pnpm start
```

### First Run Checklist

- [ ] The `.env` file is configured.
- [ ] The WhatsApp phone number uses international format.
- [ ] The bot starts successfully.
- [ ] A QR code or pairing code is displayed if the device has not been linked.
- [ ] The device is linked through WhatsApp.
- [ ] The bot can receive messages.

---

## 🔧 Platform-Specific Guides

### VPS/Cloud Deployment

#### Using PM2

Install PM2:

```bash
npm install -g pm2
```

Create an `ecosystem.config.cjs` file in the project directory:

```javascript
module.exports = {
  apps: [{
    name: "liora",
    script: "npm",
    args: "start",
    cwd: "/path/to/liora",
    instances: 1,
    autorestart: true,
    watch: false,
    env: {
      NODE_ENV: "production"
    }
  }]
};
```

If you use Yarn or pnpm, adjust `script` and `args` to match your package manager. Alternatively, run the Node.js executable directly with the arguments defined by the `start` script in `package.json`.

Start and manage the process:

```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup

# View logs and status
pm2 logs liora
pm2 status
```

#### Using Systemd

Create a service file:

```bash
sudo nano /etc/systemd/system/liora.service
```

The following example runs Node.js directly. Adjust `User`, `WorkingDirectory`, and the Node.js executable path for your server:

```ini
[Unit]
Description=Liora WhatsApp Bot
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=youruser
WorkingDirectory=/path/to/liora
EnvironmentFile=/path/to/liora/.env
ExecStart=/usr/bin/node --expose-gc --heapsnapshot-signal=SIGUSR2 --enable-source-maps src/main.js
Restart=on-failure
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

If Node.js is installed through a version manager, use the correct absolute path to the Node.js executable. `/usr/bin/node` above is only an example.

Reload systemd and start the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable liora
sudo systemctl start liora

# Check status
sudo systemctl status liora

# View logs
sudo journalctl -u liora -f
```

### Docker Deployment

Example Dockerfile using Node.js and npm:

```dockerfile
FROM node:slim

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

CMD ["npm", "start"]
```

If you use npm with `package-lock.json`, you can use `npm ci --omit=dev` instead of `npm install --omit=dev`. For Yarn or pnpm, adjust the copied lockfile and dependency installation steps accordingly.

Example `compose.yaml`:

```yaml
services:
  liora:
    build: .
    container_name: liora
    restart: unless-stopped
    volumes:
      - ./src/database:/app/src/database
      - ./.env:/app/.env
```

Make sure the database directory and `.env` file exist on the host before starting the container.

```bash
# Build and start
docker compose up -d --build

# View logs
docker compose logs -f liora

# Stop
docker compose down
```

### Pterodactyl Panel

Use a Node.js egg or Docker image with a version that satisfies `engines.node` in `package.json`.

Example startup command:

```bash
npm start
```

You can use another package manager:

```bash
yarn start
# or
pnpm start
```

**Installation Steps:**

1. Create a server with a compatible Node.js egg or image.
2. Upload the Liora source files through SFTP or your preferred deployment method.
3. Make sure the selected package manager and its lockfile are available.
4. Install dependencies.
5. Configure environment variables in the panel or `.env` file.
6. Start the server and check the console for a QR code or pairing code if required.

---

## ⚙️ Post-Installation

### Pairing Your Device

When Liora starts without an existing session, it will request device linking through the available pairing method.

1. Start Liora using your selected package manager:

   ```bash
   npm start
   # or: yarn start
   # or: pnpm start
   ```

2. Check the console for a QR code or pairing code.
3. Open WhatsApp on your phone.
4. Go to **Settings** > **Linked Devices**.
5. Select **Link a Device** and follow the pairing method shown.
6. Wait for the connection to be established.

If a session already exists, the application can reuse it on startup. Liora continues to store authentication data in SQLite through the mechanism provided by Baileys.

### Initial Configuration

Send these messages to the bot to check its response and view the available commands:

```text
.ping
.menu
```

Available commands depend on the plugins and configuration enabled in the Liora version you are running.

### Verify Installation

Check the project and database directories:

```bash
ls
ls -lh src/database/
```

Database filenames and contents may vary between versions. Do not remove the authentication database if you want to keep the stored WhatsApp session.

---

## 🔍 Troubleshooting

### Issue: `node: command not found`

Make sure Node.js is installed and its executable is available in `PATH`:

```bash
node --version
command -v node
```

If you use a version manager, activate the required Node.js version in the shell or environment where Liora runs.

### Issue: `npm`, `yarn`, or `pnpm: command not found`

Make sure your chosen package manager is installed and available in `PATH`:

```bash
command -v npm
command -v yarn
command -v pnpm
```

Use the package manager that matches the project's lockfile.

### Issue: `Permission denied`

Check file permissions and project directory ownership:

```bash
chmod +x install.sh
sudo chown -R "$USER":"$USER" /path/to/liora
```

Run commands with appropriate permissions. JavaScript source files do not need to be marked as executable.

### Issue: `Module not found`

Make sure dependencies are installed from the project directory:

```bash
# npm
npm install

# Yarn
yarn install

# pnpm
pnpm install
```

For a clean dependency installation, remove `node_modules` and reinstall using the selected package manager's lockfile:

```bash
rm -rf node_modules
```

Do not remove the lockfile unless you intend to resolve dependencies again.

### Issue: Authentication failed

Check that the pairing process was completed correctly and review the application logs.

Deleting the authentication database removes the stored device session and requires pairing again. Do not delete the database unless you intend to reset the session.

### Issue: Database locked

Make sure only one Liora instance is using the same authentication database.

```bash
# Check the service
systemctl status liora

# Stop the service before starting Liora manually
sudo systemctl stop liora
```

If you use PM2, check for duplicate Liora processes and stop them through PM2. Do not remove SQLite WAL/SHM files while the application is running.

### Logs & Debugging

Change the log levels in `.env` if you need more information:

```dotenv
LOG_LEVEL=debug
BAILEYS_LOG_LEVEL=debug
```

View logs based on your deployment method:

```bash
# PM2
pm2 logs liora --lines 100

# Systemd
sudo journalctl -u liora -f --since "10 minutes ago"

# Docker
docker compose logs -f liora
```

---

## 📞 Need Help?

- **WhatsApp Group:** [Join Community](https://chat.whatsapp.com/FtMSX1EsGHTJeynu8QmjpG)
- **GitHub Issues:** [Report Bug](https://github.com/naruyaizumi/liora/issues)
