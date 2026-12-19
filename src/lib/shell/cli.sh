
#!/bin/bash

create_cli() {
    info "Creating command-line interface..."
    echo -e "${GRAY}────────────────────────────────────────────────────────────────────────────${RESET}"

    cat > "$HELPER_FILE" <<'EOFCLI'
#!/bin/bash
set -Eeuo pipefail

SERVICE="liora"
WORK_DIR="/root/liora"
REPO_URL="https://github.com/naruyaizumi/liora.git"
BACKUP_DIR="/root/liora_backups"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
GRAY='\033[0;90m'
BOLD='\033[1m'
DIM='\033[2m'
RESET='\033[0m'

log()   { echo -e "${GRAY}[$(date '+%H:%M:%S')]${RESET} ${GREEN}✓${RESET} $1"; }
error() { echo -e "${GRAY}[$(date '+%H:%M:%S')]${RESET} ${RED}✗${RESET} $1" >&2; }
info()  { echo -e "${GRAY}[$(date '+%H:%M:%S')]${RESET} ${BLUE}ℹ${RESET} $1"; }
warn()  { echo -e "${GRAY}[$(date '+%H:%M:%S')]${RESET} ${YELLOW}⚠${RESET} $1"; }

check_runtime() {
    if ! command -v node &>/dev/null; then
        error "Node.js is not installed or not available in PATH."
        return 1
    fi

    if ! command -v yarn &>/dev/null; then
        error "Yarn is not installed or not available in PATH."
        return 1
    fi

    NODE_PATH="$(command -v node)"
    YARN_PATH="$(command -v yarn)"

    NODE_VERSION="$(node --version)"
    YARN_VERSION="$(yarn --version)"

    if [[ "$YARN_VERSION" != 1.* ]]; then
        error "Yarn Classic 1.x is required. Found: ${YARN_VERSION}"
        return 1
    fi
}

get_versions() {
    git ls-remote --tags --refs "$REPO_URL" 2>/dev/null |
        grep -oE 'refs/tags/(v)?[0-9]+\.[0-9]+\.[0-9]+$' |
        sed 's|refs/tags/||' |
        sort -Vr
}

get_latest() {
    local -a versions
    mapfile -t versions < <(get_versions)
    printf '%s\n' "${versions[0]:-}"
}

validate_sha() {
    [[ "$1" =~ ^[a-fA-F0-9]{7,40}$ ]]
}

check_config() {
    if [ ! -f "$WORK_DIR/.env" ]; then
        error "Configuration file not found."
        return 1
    fi

    local num
    num="$(grep -m1 '^PAIRING_NUMBER=' "$WORK_DIR/.env" | cut -d= -f2- | tr -d ' ' || true)"

    if [ -z "$num" ]; then
        error "PAIRING_NUMBER not configured."
        return 1
    fi

    return 0
}

check_repository() {
    if [ ! -d "$WORK_DIR" ]; then
        error "Work directory not found: $WORK_DIR"
        return 1
    fi

    if ! git -C "$WORK_DIR" rev-parse --is-inside-work-tree &>/dev/null; then
        error "Git repository not found."
        return 1
    fi
}

install_dependencies() {
    if [ ! -f "$WORK_DIR/package.json" ]; then
        error "package.json not found."
        return 1
    fi

    if [ ! -f "$WORK_DIR/yarn.lock" ]; then
        error "yarn.lock not found. Cannot perform reproducible installation."
        return 1
    fi

    info "Installing dependencies with Yarn..."

    (
        cd "$WORK_DIR"
        "$YARN_PATH" install --frozen-lockfile --non-interactive
    )
}

do_update() {
    check_runtime || return 1
    check_repository || return 1

    cd "$WORK_DIR" || return 1

    if [ -n "$(git status --porcelain)" ]; then
        error "Working tree contains local changes."
        warn "Commit, stash, or remove your changes before updating."
        return 1
    fi

    local current latest target choice
    current="$(cat .current_version 2>/dev/null || echo "unknown")"
    latest="$(get_latest)"

    if [ -z "$latest" ]; then
        error "Unable to retrieve the latest version."
        return 1
    fi

    echo ""
    echo "Current version: $current"
    echo "Latest version:  $latest"
    echo ""
    echo "1) Update to latest ($latest)"
    echo "2) Switch to development (main)"
    echo "3) Rollback to specific version"
    echo "4) Rollback to specific commit"
    echo "5) Cancel"
    echo ""
    read -r -p "Select option: " choice

    target=""

    case "$choice" in
        1)
            target="$latest"
            ;;
        2)
            target="main"
            ;;
        3)
            local -a versions
            mapfile -t versions < <(get_versions)

            if [ "${#versions[@]}" -eq 0 ]; then
                error "No release versions found."
                return 1
            fi

            echo ""
            for i in "${!versions[@]}"; do
                echo "$((i + 1))) ${versions[$i]}"
            done

            echo ""
            read -r -p "Select version: " choice

            if ! [[ "$choice" =~ ^[0-9]+$ ]] ||
                (( choice < 1 || choice > ${#versions[@]} )); then
                error "Invalid version selection."
                return 1
            fi

            target="${versions[$((choice - 1))]}"
            ;;
        4)
            read -r -p "Enter commit SHA: " target

            if ! validate_sha "$target"; then
                error "Invalid commit SHA."
                return 1
            fi
            ;;
        5)
            return 0
            ;;
        *)
            error "Invalid option."
            return 1
            ;;
    esac

    info "Fetching repository updates..."

    if ! git fetch origin --tags --prune --quiet; then
        error "Git fetch failed."
        return 1
    fi

    local target_ref

    if [ "$target" = "main" ]; then
        target_ref="refs/remotes/origin/main"

        if ! git show-ref --verify --quiet "$target_ref"; then
            error "Remote main branch not found."
            return 1
        fi
    else
        target_ref="$target"
    fi

    if ! git rev-parse --verify "${target_ref}^{commit}" &>/dev/null; then
        error "Target revision does not exist: $target"
        return 1
    fi

    local previous_commit previous_version
    previous_commit="$(git rev-parse HEAD)"
    previous_version="$(cat .current_version 2>/dev/null || true)"

    local had_version_file=false
    [ -f .current_version ] && had_version_file=true

    local was_active=false
    systemctl is-active --quiet "$SERVICE" && was_active=true

    info "Stopping Liora service..."

    if ! systemctl stop "$SERVICE"; then
        error "Failed to stop service."
        return 1
    fi

    local update_success=false

    if git checkout --detach "$target_ref"; then
        if install_dependencies; then
            update_success=true
        fi
    fi

    if $update_success; then
        printf '%s\n' "$target" > .current_version

        if ! $was_active || systemctl start "$SERVICE"; then
            log "Updated to $target"
            return 0
        fi

        error "Updated code, but service failed to start."
    else
        error "Failed to update to $target."
    fi

    warn "Restoring previous revision..."

    if ! git checkout --detach "$previous_commit"; then
        error "Failed to restore previous Git revision."
        return 1
    fi

    if $had_version_file; then
        printf '%s\n' "$previous_version" > .current_version
    else
        rm -f .current_version
    fi

    if ! install_dependencies; then
        error "Failed to restore previous dependencies."
    fi

    if $was_active; then
        if ! systemctl start "$SERVICE"; then
            error "Failed to restart previous service."
        fi
    fi

    error "Update failed. Previous revision restored."
    return 1
}

do_backup() {
    mkdir -p "$BACKUP_DIR"

    local backup
    backup="$BACKUP_DIR/backup_$(date +%Y%m%d_%H%M%S).tar.gz"

    cd "$WORK_DIR" || {
        error "Work directory not found."
        return 1
    }

    if ! tar -czf "$backup" \
        --exclude='./node_modules' \
        --exclude='./logs' \
        --exclude='./.git' \
        .; then
        error "Failed to create backup."
        rm -f "$backup"
        return 1
    fi

    log "Backup created: $backup"
}

do_restore() {
    if [ ! -d "$BACKUP_DIR" ]; then
        error "No backups found."
        return 1
    fi

    local -a backups

    mapfile -t backups < <(
        find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.tar.gz' -printf '%T@ %p\n' |
            sort -rn |
            cut -d' ' -f2-
    )

    if [ "${#backups[@]}" -eq 0 ]; then
        error "No backups found."
        return 1
    fi

    echo ""

    for i in "${!backups[@]}"; do
        echo "$((i + 1))) $(basename "${backups[$i]}")"
    done

    echo ""
    read -r -p "Select backup: " choice

    if ! [[ "$choice" =~ ^[0-9]+$ ]] ||
        (( choice < 1 || choice > ${#backups[@]} )); then
        error "Invalid backup selection."
        return 1
    fi

    local backup="${backups[$((choice - 1))]}"

    if ! tar -tzf "$backup" >/dev/null 2>&1; then
        error "Backup archive is invalid or corrupted."
        return 1
    fi

    read -r -p "Restore this backup? [y/N]: " confirm

    if [[ ! "$confirm" =~ ^[Yy]$ ]]; then
        info "Restore cancelled."
        return 0
    fi

    if ! systemctl stop "$SERVICE"; then
        error "Failed to stop service."
        return 1
    fi

    if ! tar -xzf "$backup" -C "$WORK_DIR"; then
        error "Failed to restore backup."
        return 1
    fi

    if systemctl start "$SERVICE"; then
        log "Backup restored."
    else
        error "Backup restored, but service failed to start."
        return 1
    fi
}

do_clean() {
    if [ -d "$WORK_DIR/logs" ]; then
        find "$WORK_DIR/logs" -type f -name '*.log' -mtime +7 -delete 2>/dev/null || true
    fi

    journalctl --vacuum-time=7d --quiet 2>/dev/null || true

    log "Logs cleaned."
}

do_stats() {
    echo ""
    echo "Service Status"
    echo "=============="
    systemctl status "$SERVICE" --no-pager -l || true

    echo ""
    echo "Resources"
    echo "========="

    local pid
    pid="$(systemctl show "$SERVICE" --property=MainPID --value 2>/dev/null)"

    if [ "$pid" != "0" ] && [ -n "$pid" ]; then
        echo "Memory: $(($(ps -p "$pid" -o rss= 2>/dev/null || echo 0) / 1024))MB"
        echo "CPU: $(ps -p "$pid" -o %cpu= 2>/dev/null || echo 0)%"
    fi

    echo "Disk: $(du -sh "$WORK_DIR" 2>/dev/null | cut -f1)"
    echo ""
}

do_health() {
    echo ""
    echo "Health Check"
    echo "============"

    if systemctl is-active --quiet "$SERVICE"; then
        echo "[OK] Bot is running"
    else
        echo "[FAIL] Bot is stopped"
    fi

    [ -f "$WORK_DIR/.env" ] && echo "[OK] Config exists" || echo "[FAIL] Config missing"
    [ -f "$WORK_DIR/package.json" ] && echo "[OK] package.json exists" || echo "[FAIL] package.json missing"
    [ -f "$WORK_DIR/yarn.lock" ] && echo "[OK] yarn.lock exists" || echo "[FAIL] yarn.lock missing"

    if check_runtime; then
        echo "[OK] Node.js: $NODE_VERSION"
        echo "[OK] Yarn: $YARN_VERSION"
    else
        echo "[FAIL] Runtime environment unavailable"
    fi

    echo ""
}

case "${1:-help}" in
    start)
        if check_config && systemctl start "$SERVICE"; then
            log "Bot started."
        else
            error "Failed to start."
            exit 1
        fi
        ;;
    stop)
        if systemctl stop "$SERVICE"; then
            log "Bot stopped."
        else
            error "Failed to stop."
            exit 1
        fi
        ;;
    restart)
        if check_config && systemctl restart "$SERVICE"; then
            log "Bot restarted."
        else
            error "Failed to restart."
            exit 1
        fi
        ;;
    status)
        systemctl status "$SERVICE" --no-pager
        ;;
    log|logs)
        journalctl -u "$SERVICE" -f -o cat
        ;;
    tail)
        lines="${2:-50}"

        if ! [[ "$lines" =~ ^[0-9]+$ ]] || (( lines < 1 )); then
            error "Invalid line count."
            exit 1
        fi

        journalctl -u "$SERVICE" -n "$lines" --no-pager
        ;;
    config)
        "${EDITOR:-nano}" "$WORK_DIR/.env"
        ;;
    update)
        do_update
        ;;
    version)
        echo "Current: $(cat "$WORK_DIR/.current_version" 2>/dev/null || echo unknown)"
        echo "Latest:  $(get_latest)"
        ;;
    backup)
        do_backup
        ;;
    restore)
        do_restore
        ;;
    clean)
        do_clean
        ;;
    stats)
        do_stats
        ;;
    health)
        do_health
        ;;
    monitor)
        if [ -f "$WORK_DIR/monitor.sh" ]; then
            bash "$WORK_DIR/monitor.sh"
        else
            error "Monitor not found."
            exit 1
        fi
        ;;
    help|--help|-h|*)
        cat <<EOF

Liora Bot Command-Line Interface
=================================

BASIC COMMANDS
  start          Start the WhatsApp bot
  stop           Stop the bot
  restart        Restart the bot
  status         Show service status

LOGS & MONITORING
  log            View live logs (Ctrl+C to exit)
  logs           Alias for 'log'
  tail [n]       Show last n log lines (default: 50)
  stats          Show performance statistics
  health         Run health check
  monitor        Run health monitor script

CONFIGURATION
  config         Edit .env configuration file

MAINTENANCE
  update         Interactive version update
  version        Show current and latest version
  backup         Create backup of bot data
  restore        Restore from backup
  clean          Clean old log files

HELP
  help           Show this help message
  --help         Show this help message
  -h             Show this help message

EXAMPLES
  bot start      Start the bot
  bot log        View live logs
  bot tail 100   Show last 100 log lines
  bot backup     Create a backup
  bot update     Update to latest version

For more information: https://github.com/naruyaizumi/liora

EOF
        ;;
esac
EOFCLI

    chmod 0755 "$HELPER_FILE" || {
        error "Failed to make CLI executable."
        exit 1
    }

    log "CLI tool created: ${DIM}${HELPER_FILE}${RESET}"
    echo ""
}
