
#!/bin/bash
# Liora Bot Installer - Production Ready

set -Eeuo pipefail

GITHUB_RAW="https://raw.githubusercontent.com/naruyaizumi/liora/main/src/lib/shell"

export SERVICE_NAME="liora"
export SYSTEMD_SERVICE="/etc/systemd/system/liora.service"
export HELPER_FILE="/usr/local/bin/bot"
export WORK_DIR="/root/liora"
export REPO_URL="https://github.com/naruyaizumi/liora.git"
export BACKUP_DIR="/root/liora_backups"

export RED='\033[0;31m'
export GREEN='\033[0;32m'
export YELLOW='\033[0;33m'
export BLUE='\033[0;34m'
export MAGENTA='\033[0;35m'
export CYAN='\033[0;36m'
export WHITE='\033[0;37m'
export GRAY='\033[0;90m'
export BOLD='\033[1m'
export DIM='\033[2m'
export RESET='\033[0m'

log() {
    echo -e "${GRAY}[$(date '+%Y-%m-%d %H:%M:%S')]${RESET} ${GREEN}✓${RESET} $1"
}

error() {
    echo -e "${GRAY}[$(date '+%Y-%m-%d %H:%M:%S')]${RESET} ${RED}✗${RESET} $1" >&2
}

info() {
    echo -e "${GRAY}[$(date '+%Y-%m-%d %H:%M:%S')]${RESET} ${BLUE}ℹ${RESET} $1"
}

warn() {
    echo -e "${GRAY}[$(date '+%Y-%m-%d %H:%M:%S')]${RESET} ${YELLOW}⚠${RESET} $1"
}

export -f log error info warn

on_error() {
    local exit_code=$?
    error "Installation failed at line ${BASH_LINENO[0]:-unknown} (exit code: ${exit_code})."
    exit "$exit_code"
}

trap on_error ERR

check_root() {
    if [ "${EUID}" -ne 0 ]; then
        error "Please run this installer as root."
        exit 1
    fi
}

check_curl() {
    if ! command -v curl &>/dev/null; then
        info "Installing curl..."

        if command -v apt-get &>/dev/null; then
            apt-get update -qq
            apt-get install -y curl
        elif command -v dnf &>/dev/null; then
            dnf install -y curl
        elif command -v yum &>/dev/null; then
            yum install -y curl
        else
            error "Cannot install curl. Please install it manually."
            exit 1
        fi
    fi
}

check_runtime() {
    info "Checking runtime environment..."

    if ! command -v node &>/dev/null; then
        error "Node.js is not installed or not available in PATH."
        exit 1
    fi

    if ! command -v yarn &>/dev/null; then
        error "Yarn Classic is not installed or not available in PATH."
        exit 1
    fi

    export NODE_PATH="$(command -v node)"
    export YARN_PATH="$(command -v yarn)"

    export NODE_VERSION="$(node --version)"
    export YARN_VERSION="$(yarn --version)"

    if [[ "$YARN_VERSION" != 1.* ]]; then
        error "Yarn Classic 1.x is required. Found: ${YARN_VERSION}"
        exit 1
    fi

    log "Node.js runtime: ${CYAN}${NODE_VERSION}${RESET}"
    log "Yarn runtime: ${CYAN}v${YARN_VERSION}${RESET}"
    log "Node.js path: ${DIM}${NODE_PATH}${RESET}"
    log "Yarn path: ${DIM}${YARN_PATH}${RESET}"
}

load_script() {
    local script="$1"
    local url="${GITHUB_RAW}/${script}"
    local temp

    temp="$(mktemp "/tmp/liora_${script}.XXXXXX")"

    info "Loading ${CYAN}${script}${RESET}..."

    if ! curl -fsSL "$url" -o "$temp"; then
        rm -f "$temp"
        error "Failed to download ${script}"
        exit 1
    fi

    if ! source "$temp"; then
        rm -f "$temp"
        error "Failed to source ${script}"
        exit 1
    fi

    rm -f "$temp"
}

show_completion() {
    local current
    current="$(cat "$WORK_DIR/.current_version" 2>/dev/null || echo "unknown")"

    clear

    cat <<EOF

${BOLD}${GREEN} ✦ Installation Complete ✦ ${RESET}
${GRAY}────────────────────────────────────────────────────────────${RESET}

${BOLD}${CYAN}System Information${RESET}
${GRAY}────────────────────────────────────────────────────────────${RESET}
  ${WHITE}Operating System${RESET} : ${YELLOW}${OS_ID:-unknown}${RESET} ${DIM}${OS_VERSION:-}${RESET}
  ${WHITE}Liora Version${RESET}    : ${MAGENTA}${current}${RESET}
  ${WHITE}Node.js Runtime${RESET}  : ${CYAN}${NODE_VERSION}${RESET}
  ${WHITE}Yarn Runtime${RESET}     : ${CYAN}v${YARN_VERSION}${RESET}

${BOLD}${CYAN}Installation Paths${RESET}
${GRAY}────────────────────────────────────────────────────────────${RESET}
  ${WHITE}Bot Directory${RESET} : ${DIM}${WORK_DIR}${RESET}
  ${WHITE}Configuration${RESET} : ${DIM}${WORK_DIR}/.env${RESET}
  ${WHITE}Log Directory${RESET} : ${DIM}${WORK_DIR}/logs/${RESET}
  ${WHITE}CLI Command${RESET}   : ${DIM}${HELPER_FILE}${RESET}

${BOLD}${CYAN}Quick Start${RESET}
${GRAY}────────────────────────────────────────────────────────────${RESET}
  ${GREEN}bot start${RESET}   → Start the WhatsApp bot
  ${GREEN}bot log${RESET}     → View live logs
  ${GREEN}bot status${RESET}  → Check bot status
  ${GREEN}bot${RESET}         → Show all commands

${BOLD}${CYAN}Next Steps${RESET}
${GRAY}────────────────────────────────────────────────────────────${RESET}
  ${DIM}1.${RESET} ${CYAN}bot config${RESET}   → Review configuration
  ${DIM}2.${RESET} ${CYAN}bot start${RESET}    → Launch the bot
  ${DIM}3.${RESET} ${CYAN}bot log${RESET}      → Monitor activity

${GRAY}────────────────────────────────────────────────────────────${RESET}
${DIM}Repository:${RESET} ${BLUE}https://github.com/naruyaizumi/liora${RESET}
${DIM}Issues:${RESET}     ${BLUE}https://github.com/naruyaizumi/liora/issues${RESET}

${GRAY}────────────────────────────────────────────────────────────${RESET}
${DIM}Liora Bot is ready to operate.${RESET}

EOF
}

print_banner() {
    clear

    cat <<EOF
${BOLD}${MAGENTA}
 ✦ LIORA BOT INSTALLER ✦
${RESET}
${GRAY}────────────────────────────────────────${RESET}
${CYAN}Repo${RESET}   : ${BLUE}github.com/naruyaizumi/liora${RESET}
${CYAN}License${RESET}: Apache 2.0
${CYAN}Author${RESET} : Naruya Izumi
${GRAY}────────────────────────────────────────${RESET}
EOF
}

main() {
    check_root
    print_banner
    check_curl
    check_runtime

    load_script "deps.sh"
    load_script "version.sh"
    load_script "config.sh"
    load_script "service.sh"
    load_script "cli.sh"

    install_dependencies
    select_version
    clone_and_install
    configure_bot
    create_service
    create_cli

    show_completion
}

main "$@"
