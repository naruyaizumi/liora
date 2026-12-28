# Project Overview

| Item | Value |
| --- | --- |
| Name | Liora |
| Type | WhatsApp bot and engine |
| Owner | Naruya Izumi ([@naruyaizumi](https://github.com/naruyaizumi)) |
| License | Apache-2.0 |
| Runtime | Node.js, ES modules |
| Deployment | Long-running service, typically systemd |
| Primary test account | WhatsApp Business |

## What Liora Does

- Handles WhatsApp messages, events and chat state.
- Runs plugin commands for downloads, media conversion, stickers, groups, communities, calls and owner tools.
- Keeps a local message store so retries, polls and history work across restarts.

## What Liora Is Not

- Not an official WhatsApp product. It uses an unofficial client library, so account restriction is a real risk.
- Not a bulk messaging or surveillance tool. Do not build features for spam, mass unsolicited messaging or covert monitoring.
