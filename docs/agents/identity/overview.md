# Project Overview

| Item | Value |
| --- | --- |
| Name | Liora |
| Type | Open-source, plugin-based WhatsApp automation framework |
| Owner | Naruya Izumi ([@naruyaizumi](https://github.com/naruyaizumi)) |
| License | Apache-2.0 |
| Runtime | Node.js, ES modules |
| WhatsApp integration | Baileys unofficial client library; not the official Business Platform API |
| Deployment | Long-running service; installer supports systemd, launchd, or a native supervisor where detected |
| Automated tests | Simulated WhatsApp interactions and temporary databases; no live account is required |

## What Liora Does

- Handles WhatsApp messages, events, and chat state.
- Runs plugin commands for information, downloads, media conversion, stickers, groups, communities, calls, and owner tools.
- Keeps a local message store so retries, polls, and history work across restarts.

## What Liora Is Not

- Not an official WhatsApp product or a sandboxed plugin runtime. Account restriction is a real risk with unofficial clients.
- Not a bulk messaging or surveillance tool. Do not build features for spam, mass unsolicited messaging, or covert monitoring.
- Not automatically production-ready. Live-account compatibility and deployment behavior require separate verification.
