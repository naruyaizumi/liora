#!/usr/bin/env bash

set -Eeuo pipefail

GITHUB_RAW="${LIORA_RAW_URL:-https://raw.githubusercontent.com/naruyaizumi/liora/main/apps/bot/scripts/shell}"
MODULES=(core.sh deps.sh version.sh config.sh service.sh cli.sh)
LOCAL_DIR="${LIORA_LOCAL_SHELL_DIR:-}"

if [ -z "$LOCAL_DIR" ] && [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
    candidate="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || true)"
    if [ -n "$candidate" ] && [ -f "$candidate/apps/bot/scripts/shell/core.sh" ] && [ -f "$candidate/apps/bot/scripts/shell/service.sh" ]; then LOCAL_DIR="$candidate/apps/bot/scripts/shell"; fi
fi

usage() {
    cat <<'EOFUSAGE'
Liora Bot Installer

Usage: bash install.sh [options]

  -y, --yes               Accept defaults and skip every confirmation
      --dir PATH          Install directory (default: ~/liora)
      --version REF       latest | main | <tag> | <commit sha>
      --pm NAME           Force package manager: npm | yarn | pnpm | bun
      --node PATH         Use a specific Node.js binary
      --backend NAME      systemd | systemd-user | launchd | native
      --tz NAME           Timezone, for example Asia/Jakarta
      --skip-deps         Do not install system packages
  -h, --help              Show this help

Unattended example:
  LIORA_PAIRING_NUMBER=628123456789 bash install.sh --yes --pm pnpm

Every option has an environment variable equivalent (LIORA_DIR, LIORA_VERSION,
LIORA_PM, LIORA_NODE, LIORA_BACKEND, LIORA_TZ, LIORA_SKIP_DEPS, LIORA_YES, ...).
EOFUSAGE
}

parse_args() {
    while [ "$#" -gt 0 ]; do
        case "$1" in
            -y | --yes) export LIORA_YES=1 ;;
            --dir) export LIORA_DIR="${2:?--dir needs a value}"; shift ;;
            --version) export LIORA_VERSION="${2:?--version needs a value}"; shift ;;
            --pm) export LIORA_PM="${2:?--pm needs a value}"; shift ;;
            --node) export LIORA_NODE="${2:?--node needs a value}"; shift ;;
            --backend) export LIORA_BACKEND="${2:?--backend needs a value}"; shift ;;
            --tz) export LIORA_TZ="${2:?--tz needs a value}"; shift ;;
            --skip-deps) export LIORA_SKIP_DEPS=1 ;;
            -h | --help)
                usage
                exit 0
                ;;
            *)
                printf 'Unknown option: %s\n\n' "$1" >&2
                usage >&2
                exit 1
                ;;
        esac
        shift
    done
    if [ "${LIORA_VERSION:-}" = latest ]; then unset LIORA_VERSION; fi
}

bootstrap_fetcher() {
    if command -v curl >/dev/null 2>&1 || command -v wget >/dev/null 2>&1; then return 0; fi

    local sudo=""
    if [ "$(id -u)" != 0 ] && command -v sudo >/dev/null 2>&1; then sudo="sudo"; fi

    printf 'curl/wget not found; trying to install curl...\n' >&2
    if command -v pkg >/dev/null 2>&1 && [ -n "${PREFIX:-}" ] && [[ "$PREFIX" == *com.termux* ]]; then
        pkg install -y curl
    elif command -v apt-get >/dev/null 2>&1; then
        $sudo apt-get update -qq && $sudo apt-get install -y -qq curl
    elif command -v dnf >/dev/null 2>&1; then
        $sudo dnf install -y -q curl
    elif command -v yum >/dev/null 2>&1; then
        $sudo yum install -y -q curl
    elif command -v apk >/dev/null 2>&1; then
        $sudo apk add --no-cache curl
    elif command -v pacman >/dev/null 2>&1; then
        $sudo pacman -Sy --noconfirm curl
    elif command -v zypper >/dev/null 2>&1; then
        $sudo zypper --non-interactive install curl
    elif command -v brew >/dev/null 2>&1; then
        brew install curl
    else
        printf 'Cannot install curl automatically. Please install curl or wget and retry.\n' >&2
        exit 1
    fi
}

fetch_file() {
    local url="$1" dest="$2"
    if command -v curl >/dev/null 2>&1; then
        curl -fsSL --retry 3 --retry-delay 2 -o "$dest" "$url"
    else
        wget -q -O "$dest" "$url"
    fi
}

load_module() {
    local name="$1" dest="$STATE_DIR/lib/$1"
    mkdir -p "$STATE_DIR/lib"

    if [ -n "$LOCAL_DIR" ] && [ -f "$LOCAL_DIR/$name" ]; then
        cp "$LOCAL_DIR/$name" "$dest"
    else
        local tmp="$dest.part"
        if ! fetch_file "${GITHUB_RAW}/${name}" "$tmp"; then
            rm -f "$tmp"
            die "Failed to download ${name}"
        fi
        mv -f "$tmp" "$dest"
    fi

    # shellcheck disable=SC1090
    . "$dest" || die "Failed to load ${name}"
}

on_error() {
    local code=$?
    error "Installation failed at line ${BASH_LINENO[0]:-unknown} (exit code: ${code})."
    exit "$code"
}

print_banner() {
    clear_screen
    say "${BOLD}${MAGENTA}"
    say " ${STAR} LIORA BOT INSTALLER ${STAR}"
    say "${RESET}"
    rule
    say "${CYAN}Repo${RESET}   : ${BLUE}${REPO_URL%.git}${RESET}"
    say "${CYAN}License${RESET}: Apache 2.0"
    say "${CYAN}Author${RESET} : Naruya Izumi"
    rule
}

show_completion() {
    local current pm_line
    current="$(cat "$WORK_DIR/.current_version" 2>/dev/null || echo unknown)"
    pm_line="${PM_NAME:-unknown} ${PM_VERSION:-}"

    clear_screen
    say ""
    say "${BOLD}${GREEN} ${STAR} Installation Complete ${STAR} ${RESET}"
    rule
    say ""
    say "${BOLD}${CYAN}System Information${RESET}"
    rule
    say "  ${WHITE}Platform${RESET}        : ${YELLOW}$(platform_label)${RESET}"
    say "  ${WHITE}Liora Version${RESET}   : ${MAGENTA}${current}${RESET}"
    say "  ${WHITE}Node.js Runtime${RESET} : ${CYAN}${NODE_VERSION}${RESET} ${DIM}${NODE_BIN}${RESET}"
    say "  ${WHITE}Package Manager${RESET} : ${CYAN}${pm_line}${RESET}"
    say "  ${WHITE}Service Backend${RESET} : ${CYAN}$(backend_label)${RESET}"
    say ""
    say "${BOLD}${CYAN}Installation Paths${RESET}"
    rule
    say "  ${WHITE}Bot Directory${RESET} : ${DIM}${WORK_DIR}${RESET}"
    say "  ${WHITE}Configuration${RESET} : ${DIM}${WORK_DIR}/.env${RESET}"
    say "  ${WHITE}Log Directory${RESET} : ${DIM}${WORK_DIR}/logs/${RESET}"
    say "  ${WHITE}CLI Command${RESET}   : ${DIM}${HELPER_FILE}${RESET}"
    say ""
    say "${BOLD}${CYAN}Quick Start${RESET}"
    rule
    say "  ${GREEN}${CLI_NAME} start${RESET}   ${ARROW} Start the WhatsApp bot"
    say "  ${GREEN}${CLI_NAME} log${RESET}     ${ARROW} View live logs"
    say "  ${GREEN}${CLI_NAME} status${RESET}  ${ARROW} Check bot status"
    say "  ${GREEN}${CLI_NAME} doctor${RESET}  ${ARROW} Inspect the detected environment"
    say "  ${GREEN}${CLI_NAME}${RESET}         ${ARROW} Show all commands"
    say ""
    if [ "$IS_TERMUX" = 1 ]; then
        say "${DIM}Termux: install the Termux:Boot app to start the bot automatically after a reboot.${RESET}"
    fi
    if [ "$SERVICE_BACKEND" = native ] && [ "$IS_TERMUX" != 1 ]; then
        say "${DIM}No init system detected: the bot runs under a built-in supervisor and will not auto-start after a reboot.${RESET}"
    fi
    rule
    say "${DIM}Repository:${RESET} ${BLUE}${REPO_URL%.git}${RESET}"
    say "${DIM}Issues:${RESET}     ${BLUE}${REPO_URL%.git}/issues${RESET}"
    say ""
    say "${DIM}Liora Bot is ready to operate.${RESET}"
    say ""
}

main() {
    parse_args "$@"
    if [ -z "$LOCAL_DIR" ]; then bootstrap_fetcher; fi

    STATE_DIR="${LIORA_STATE_DIR:-${XDG_CONFIG_HOME:-${HOME:-/tmp}/.config}/${LIORA_SERVICE_NAME:-liora}}"
    error() { printf '[x] %s\n' "$*" >&2; }
    die() {
        error "$*"
        exit 1
    }

    load_module core.sh
    init_ui
    trap on_error ERR

    detect_platform
    detect_privilege
    detect_pkg_manager
    detect_tty
    init_paths
    resolve_bin_dir
    augment_path
    mkdir -p "$STATE_DIR"

    print_banner

    local m
    for m in deps.sh version.sh config.sh service.sh cli.sh; do
        load_module "$m"
    done

    if [ "$IS_ROOT" != 1 ]; then
        info "Running without root: a user-level installation will be created."
    fi

    install_dependencies
    select_version
    clone_and_install
    configure_bot

    if [ "${LIORA_NO_SERVICE:-0}" = 1 ]; then
        detect_service_backend
        if [ -z "$NODE_BIN" ]; then select_node || true; fi
        detect_entry "$WORK_DIR" || true
        prepare_runtime
        write_state
        warn "Skipping service creation (LIORA_NO_SERVICE=1)."
    else
        create_service
    fi
    create_cli

    show_completion
}

main "$@"
