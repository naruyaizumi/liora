#!/usr/bin/env bash

path_in_env() {
    case ":$PATH:" in
        *":$1:"*) return 0 ;;
    esac
    return 1
}

ensure_bin_in_path() {
    if path_in_env "$BIN_DIR"; then return 0; fi
    warn "${BIN_DIR} is not in your PATH."
    if ! confirm "Add it to your shell profile?" Y LIORA_EDIT_PROFILE; then
        say "  ${DIM}Add manually:${RESET} export PATH=\"${BIN_DIR}:\$PATH\""
        return 0
    fi
    local rc line="export PATH=\"${BIN_DIR}:\$PATH\""
    for rc in "$USER_HOME/.bashrc" "$USER_HOME/.zshrc" "$USER_HOME/.profile"; do
        if [ -f "$rc" ] || [ "$rc" = "$USER_HOME/.profile" ]; then
            if ! grep -qsF "$line" "$rc"; then printf '\n%s\n' "$line" >>"$rc"; fi
        fi
    done
    log "PATH updated. Restart your terminal or run: ${CYAN}export PATH=\"${BIN_DIR}:\$PATH\"${RESET}"
}

create_cli() {
    info "Creating command-line interface..."
    rule

    mkdir -p "$BIN_DIR" || die "Cannot create ${BIN_DIR}."
    if [ ! -w "$BIN_DIR" ]; then die "Cannot write to ${BIN_DIR}. Set LIORA_BIN_DIR to a writable directory."; fi

    {
        printf '#!%s\n' "$BASH_BIN"
        printf 'STATE_DIR=%q\n' "$STATE_DIR"
        cat <<'EOFCLI'
set -Eeuo pipefail

. "$STATE_DIR/lib/core.sh"
. "$STATE_DIR/lib/service.sh"

init_ui
detect_platform
detect_privilege
detect_pkg_manager
detect_tty
STATE_FILE="$STATE_DIR/install.conf"
if ! load_state; then
    printf 'Liora is not installed (missing %s).\n' "$STATE_FILE" >&2
    exit 1
fi
USER_HOME="${USER_HOME:-${HOME:-}}"
augment_path
svc_paths

require_runtime() {
    if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ] && "$NODE_BIN" -e 0 >/dev/null 2>&1; then
        NODE_VERSION="$("$NODE_BIN" --version 2>/dev/null || echo unknown)"
        NODE_BIN_DIR="${NODE_BIN%/*}"
        PATH="$NODE_BIN_DIR:$PATH"
        export PATH
        return 0
    fi
    warn "Stored Node.js path is no longer valid; searching again..."
    if ! select_node; then
        error "Node.js is not installed or not available."
        return 1
    fi
    log "Using Node.js ${NODE_VERSION} at ${NODE_BIN}"
    refresh_service
}

check_config() {
    if [ ! -f "$WORK_DIR/.env" ]; then
        error "Configuration file not found."
        return 1
    fi
    if [ -z "$(env_get "$WORK_DIR/.env" PAIRING_NUMBER)" ]; then
        error "PAIRING_NUMBER not configured."
        return 1
    fi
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

list_versions() {
    local line
    VERSIONS=()
    while IFS= read -r line; do
        if [ -n "$line" ]; then VERSIONS+=("$line"); fi
    done < <(get_versions)
}

do_update() {
    require_runtime || return 1
    check_repository || return 1
    cd "$WORK_DIR" || return 1

    if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
        error "Working tree contains local changes."
        warn "Commit, stash, or remove your changes before updating."
        return 1
    fi

    local current latest target="" choice arg="${1:-}"
    current="$(cat .current_version 2>/dev/null || echo unknown)"
    list_versions
    latest=""
    if [ "${#VERSIONS[@]}" -gt 0 ]; then latest="${VERSIONS[0]}"; fi

    if [ -z "$latest" ] && [ -z "$arg" ]; then
        error "Unable to retrieve the latest version."
        return 1
    fi

    case "$arg" in
        "") ;;
        latest) target="$latest" ;;
        *) target="$arg" ;;
    esac

    if [ -z "$target" ]; then
        if [ "$HAVE_TTY" != 1 ]; then
            error "Interactive input unavailable. Use: ${CLI_NAME} update latest|main|<version>|<sha>"
            return 1
        fi
        echo ""
        say "Current version: $current"
        say "Latest version:  $latest"
        echo ""
        say "1) Update to latest ($latest)"
        say "2) Switch to development (main)"
        say "3) Rollback to specific version"
        say "4) Rollback to specific commit"
        say "5) Cancel"
        echo ""
        tty_read choice "Select option: "
        case "$choice" in
            1) target="$latest" ;;
            2) target="main" ;;
            3)
                if [ "${#VERSIONS[@]}" -eq 0 ]; then
                    error "No release versions found."
                    return 1
                fi
                echo ""
                local i
                for i in "${!VERSIONS[@]}"; do say "$((i + 1))) ${VERSIONS[$i]}"; done
                echo ""
                tty_read choice "Select version: "
                if ! [[ "$choice" =~ ^[0-9]+$ ]] || ((choice < 1 || choice > ${#VERSIONS[@]})); then
                    error "Invalid version selection."
                    return 1
                fi
                target="${VERSIONS[$((choice - 1))]}"
                ;;
            4) tty_read target "Enter commit SHA: " ;;
            5) return 0 ;;
            *)
                error "Invalid option."
                return 1
                ;;
        esac
    fi

    if [ "$target" != main ]; then
        local known=0 v
        if [ "${#VERSIONS[@]}" -gt 0 ]; then
            for v in "${VERSIONS[@]}"; do
                if [ "$v" = "$target" ]; then known=1; fi
            done
        fi
        if [ "$known" = 0 ] && ! validate_sha "$target"; then
            error "Unknown version or invalid commit SHA: $target"
            return 1
        fi
    fi

    info "Fetching repository updates..."
    if ! git fetch origin --tags --prune --quiet; then
        error "Git fetch failed."
        return 1
    fi

    local target_ref="$target"
    if [ "$target" = main ]; then
        target_ref="refs/remotes/origin/main"
        if ! git show-ref --verify --quiet "$target_ref"; then
            error "Remote main branch not found."
            return 1
        fi
    fi

    if ! git rev-parse --verify "${target_ref}^{commit}" &>/dev/null; then
        error "Target revision does not exist: $target"
        return 1
    fi

    local previous_commit previous_version had_version_file=false was_active=false
    previous_commit="$(git rev-parse HEAD)"
    previous_version="$(cat .current_version 2>/dev/null || true)"
    if [ -f .current_version ]; then had_version_file=true; fi
    if svc_is_active; then was_active=true; fi

    info "Stopping ${SERVICE_NAME} service..."
    if ! svc_stop; then
        error "Failed to stop service."
        return 1
    fi

    local update_success=false
    if git checkout --detach "$target_ref"; then
        if check_engines "$WORK_DIR" && pm_install_deps "$WORK_DIR"; then update_success=true; fi
    fi

    if $update_success; then
        printf '%s\n' "$target" >.current_version
        refresh_service || warn "Service refresh failed; keeping existing configuration."
        if ! $was_active || svc_start; then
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
        printf '%s\n' "$previous_version" >.current_version
    else
        rm -f .current_version
    fi
    if ! pm_install_deps "$WORK_DIR"; then error "Failed to restore previous dependencies."; fi
    refresh_service || true
    if $was_active; then
        if ! svc_start; then error "Failed to restart previous service."; fi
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
    if ! (umask 077 && tar -czf "$backup" --exclude='./node_modules' --exclude='./logs' --exclude='./.git' .); then
        error "Failed to create backup."
        rm -f "$backup"
        return 1
    fi
    chmod 600 "$backup" 2>/dev/null || true
    log "Backup created: $backup"
}

do_restore() {
    local -a backups=()
    local f choice i confirm_restore backup
    if [ -d "$BACKUP_DIR" ]; then
        while IFS= read -r f; do
            if [ -n "$f" ]; then backups+=("$f"); fi
        done < <(ls -1t "$BACKUP_DIR"/*.tar.gz 2>/dev/null || true)
    fi
    if [ "${#backups[@]}" -eq 0 ]; then
        error "No backups found."
        return 1
    fi
    echo ""
    for i in "${!backups[@]}"; do say "$((i + 1))) $(basename "${backups[$i]}")"; done
    echo ""
    tty_read choice "Select backup: "
    if ! [[ "$choice" =~ ^[0-9]+$ ]] || ((choice < 1 || choice > ${#backups[@]})); then
        error "Invalid backup selection."
        return 1
    fi
    backup="${backups[$((choice - 1))]}"
    if ! tar -tzf "$backup" >/dev/null 2>&1; then
        error "Backup archive is invalid or corrupted."
        return 1
    fi
    tty_read confirm_restore "Restore this backup? [y/N]: "
    if [[ ! "$confirm_restore" =~ ^[Yy]$ ]]; then
        info "Restore cancelled."
        return 0
    fi
    svc_stop || {
        error "Failed to stop service."
        return 1
    }
    if ! tar -xzf "$backup" -C "$WORK_DIR"; then
        error "Failed to restore backup."
        return 1
    fi
    if svc_start; then
        log "Backup restored."
    else
        error "Backup restored, but service failed to start."
        return 1
    fi
}

do_clean() {
    if [ -d "$WORK_DIR/logs" ]; then
        find "$WORK_DIR/logs" -type f \( -name '*.log' -o -name '*.log.*' \) -mtime +7 -delete 2>/dev/null || true
    fi
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) jctl --vacuum-time=7d --quiet >/dev/null 2>&1 || true ;;
    esac
    log "Logs cleaned."
}

mem_used_percent() {
    if [ -r /proc/meminfo ]; then
        awk '/^MemTotal:/ {t=$2} /^MemAvailable:/ {a=$2} END {if (t>0 && a>0) printf "%d", (t-a)*100/t}' /proc/meminfo
    fi
}

do_stats() {
    echo ""
    say "Service Status"
    say "=============="
    svc_status || true
    echo ""
    say "Resources"
    say "========="
    local pid rss cpu
    pid="$(svc_pid 2>/dev/null || true)"
    if [ -n "$pid" ] && [ "$pid" != 0 ]; then
        rss="$(ps -o rss= -p "$pid" 2>/dev/null | tr -d ' ' || true)"
        cpu="$(ps -o %cpu= -p "$pid" 2>/dev/null | tr -d ' ' || true)"
        say "Memory: $((${rss:-0} / 1024))MB"
        say "CPU: ${cpu:-0}%"
    fi
    say "Disk: $(du -sh "$WORK_DIR" 2>/dev/null | cut -f1)"
    echo ""
}

do_health() {
    local ok=0
    echo ""
    say "Health Check"
    say "============"
    if svc_is_active; then say "[OK] Bot is running"; else say "[FAIL] Bot is stopped"; fi
    if [ -f "$WORK_DIR/.env" ]; then say "[OK] Config exists"; else say "[FAIL] Config missing"; fi
    if [ -f "$WORK_DIR/apps/bot/package.json" ]; then say "[OK] package.json exists"; else say "[FAIL] package.json missing"; fi
    if [ -d "$WORK_DIR/apps/bot/node_modules" ]; then
        say "[OK] node_modules installed"
    elif grep -q '"dependencies"' "$WORK_DIR/apps/bot/package.json" 2>/dev/null; then
        say "[FAIL] node_modules missing (run: ${CLI_NAME} deps)"
    fi
    if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ] && "$NODE_BIN" -e 0 >/dev/null 2>&1; then
        say "[OK] Node.js: $("$NODE_BIN" --version) ($NODE_BIN)"
        ok=1
    else
        say "[FAIL] Node.js unavailable (run: ${CLI_NAME} repair)"
    fi
    if [ "$ok" = 1 ] && resolve_pm "$WORK_DIR" >/dev/null 2>&1; then
        say "[OK] Package manager: ${PM_NAME} ${PM_VERSION}"
    else
        say "[FAIL] Package manager unavailable"
    fi
    echo ""
}

do_doctor() {
    local t nv="unavailable"
    if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ]; then nv="$("$NODE_BIN" --version 2>/dev/null || echo unavailable)"; fi
    echo ""
    say "Environment"
    say "==========="
    say "Platform        : $(platform_label)"
    say "Service backend : $(backend_label)"
    say "Service file    : ${SERVICE_FILE:-$SUP_SH}"
    say "Node.js         : ${NODE_BIN:-none} (${nv})"
    say "Node flags      : ${NODE_FLAGS:-none}"
    say "Entry           : ${ENTRY:-unknown}"
    say "Heap limit      : ${HEAP_MB:-unknown}MB"
    say "Timezone        : ${TZ_VALUE:-unknown}"
    say "Work directory  : $WORK_DIR"
    say "Backups         : $BACKUP_DIR"
    say "State           : $STATE_DIR"
    say "Package manager : ${PM_FORCE:-auto}"
    for t in git curl wget unzip ffmpeg npm yarn pnpm bun; do
        if has_cmd "$t"; then say "  [x] $t"; else say "  [ ] $t"; fi
    done
    do_health
}

do_repair() {
    info "Re-detecting runtime and regenerating the service..."
    NODE_BIN=""
    select_node || {
        error "Node.js not found."
        return 1
    }
    refresh_service
    log "Service regenerated with Node.js ${NODE_VERSION} (${NODE_BIN})."
    if svc_is_active; then
        info "Restarting to apply changes..."
        svc_restart
    fi
}

do_deps() {
    require_runtime || return 1
    check_repository || return 1
    pm_install_deps "$WORK_DIR"
}

mlog() { printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" >>"$WORK_DIR/logs/monitor.log"; }

do_monitor() {
    mkdir -p "$WORK_DIR/logs"
    local m d
    if ! svc_is_active; then
        mlog "Service down, attempting restart..."
        svc_restart >>"$WORK_DIR/logs/monitor.log" 2>&1 || mlog "Restart failed."
    fi
    m="$(mem_used_percent || true)"
    if [[ "$m" =~ ^[0-9]+$ ]] && [ "$m" -gt 85 ]; then mlog "High memory usage: ${m}%"; fi
    d="$(df -P "$WORK_DIR" 2>/dev/null | awk 'NR==2 {gsub("%", "", $5); print $5}')"
    if [[ "$d" =~ ^[0-9]+$ ]] && [ "$d" -gt 90 ]; then mlog "High disk usage: ${d}%"; fi
}

do_uninstall() {
    if ! confirm "Remove the ${SERVICE_NAME} service and the '${CLI_NAME}' command?" N; then return 0; fi
    svc_stop || true
    svc_remove || true
    local self="$CLI_PATH" state="$STATE_DIR"
    if confirm "Also delete the bot directory ${WORK_DIR}? (backups are kept)" N; then
        if [ -n "$WORK_DIR" ] && [ "$WORK_DIR" != "/" ] && [ "$WORK_DIR" != "${HOME:-/nonexistent}" ]; then rm -rf "$WORK_DIR"; fi
    fi
    rm -f "$self"
    rm -rf "$state"
    log "Uninstalled."
}

pick_editor() {
    local e
    for e in "${EDITOR:-}" nano vim vi notepad; do
        if [ -n "$e" ] && has_cmd "$e"; then
            printf '%s' "$e"
            return 0
        fi
    done
    return 1
}

show_help() {
    cat <<EOF

Liora Bot Command-Line Interface
=================================

BASIC COMMANDS
  start          Start the WhatsApp bot
  stop           Stop the bot
  restart        Restart the bot
  status         Show service status
  run            Run in the foreground (pairing and debugging)

LOGS & MONITORING
  log            View live logs (Ctrl+C to exit)
  logs           Alias for 'log'
  tail [n]       Show last n log lines (default: 50)
  stats          Show performance statistics
  health         Run health check
  doctor         Show detected environment and health
  monitor        Restart if down and log resource warnings

CONFIGURATION
  config         Edit .env configuration file

MAINTENANCE
  update [ref]   Update; ref = latest | main | <version> | <sha>
  version        Show current and latest version
  deps           Reinstall Node.js packages
  repair         Re-detect Node.js and regenerate the service
  backup         Create backup of bot data
  restore        Restore from backup
  clean          Clean old log files
  uninstall      Remove the service and this command

EXAMPLES
  ${CLI_NAME} start
  ${CLI_NAME} tail 100
  ${CLI_NAME} update latest
  LIORA_PM=pnpm ${CLI_NAME} deps

For more information: ${REPO_URL%.git}

EOF
}

case "${1:-help}" in
    start)
        if check_config && require_runtime && svc_start; then
            log "Bot started."
        else
            error "Failed to start."
            exit 1
        fi
        ;;
    stop)
        if svc_stop; then
            log "Bot stopped."
        else
            error "Failed to stop."
            exit 1
        fi
        ;;
    restart)
        if check_config && require_runtime && svc_restart; then
            log "Bot restarted."
        else
            error "Failed to restart."
            exit 1
        fi
        ;;
    status) svc_status ;;
    log | logs) svc_logs_follow ;;
    tail)
        lines="${2:-50}"
        if ! [[ "$lines" =~ ^[0-9]+$ ]] || ((lines < 1)); then
            error "Invalid line count."
            exit 1
        fi
        svc_logs_tail "$lines"
        ;;
    run)
        check_config
        require_runtime
        if svc_is_active; then warn "The service is running; stop it first to avoid a duplicate session."; fi
        exec "$RUN_SH"
        ;;
    config)
        editor="$(pick_editor)" || {
            error "No editor found. Set EDITOR."
            exit 1
        }
        "$editor" "$WORK_DIR/.env"
        ;;
    update) do_update "${2:-}" ;;
    version)
        say "Current: $(cat "$WORK_DIR/.current_version" 2>/dev/null || echo unknown)"
        say "Latest:  $(get_latest || true)"
        say "Node.js: ${NODE_BIN:-none}"
        ;;
    deps) do_deps ;;
    repair) do_repair ;;
    backup) do_backup ;;
    restore) do_restore ;;
    clean) do_clean ;;
    stats) do_stats ;;
    health) do_health ;;
    doctor) do_doctor ;;
    monitor) do_monitor ;;
    uninstall) do_uninstall ;;
    help | --help | -h | *) show_help ;;
esac
EOFCLI
    } >"$HELPER_FILE"

    chmod 0755 "$HELPER_FILE" || die "Failed to make CLI executable."
    write_monitor_script
    log "CLI tool created: ${DIM}${HELPER_FILE}${RESET}"
    ensure_bin_in_path
    echo ""
}
