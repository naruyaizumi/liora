#!/usr/bin/env bash
# =====================================================================
# liora-ctl — management CLI for the Liora Rust runtime.
# Independent of the bot's internal command router: it only manages the
# process/service, config, data, and backups.
#
# Usage: liora-ctl.sh <command> [args]
#   start | stop | restart | status | logs | tail [N] | update [REF]
#   doctor | backup | restore <file> | uninstall
# =====================================================================
set -Eeuo pipefail

LIORA_DIR="${LIORA_DIR:-/opt/liora}"
[ -d "$LIORA_DIR" ] || LIORA_DIR="$HOME/liora"
LIORA_BACKEND="${LIORA_BACKEND:-auto}"
SERVICE_NAME="${LIORA_SERVICE_NAME:-liora-bot-rs}"
BIN="$LIORA_DIR/bin/liora-bot-rs"
ENV_FILE="$LIORA_DIR/.env"
DATA_DIR="$LIORA_DIR/data"
BACKUP_DIR="$LIORA_DIR/backups"
PID_FILE="$LIORA_DIR/liora.pid"
LOG_FILE="$LIORA_DIR/liora.log"

log()  { printf '[liora-ctl] %s\n' "$*"; }
warn() { printf '[liora-ctl] WARN: %s\n' "$*" >&2; }
die()  { printf '[liora-ctl] ERROR: %s\n' "$*" >&2; exit 1; }

SUDO=""
[ "$(id -u)" = 0 ] || { command -v sudo >/dev/null 2>&1 && SUDO="sudo"; }

detect_backend() {
    [ "$LIORA_BACKEND" != "auto" ] && return 0
    if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ] && $SUDO systemctl list-unit-files "${SERVICE_NAME}.service" >/dev/null 2>&1; then
        LIORA_BACKEND="systemd"
    else
        LIORA_BACKEND="native"
    fi
}

svc() { $SUDO systemctl "$@" "$SERVICE_NAME"; }

pid_running() {
    [ -f "$PID_FILE" ] || return 1
    local pid
    pid="$(cat "$PID_FILE")"
    [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null
}

do_start() {
    detect_backend
    [ -x "$BIN" ] || die "binary not found: $BIN (run install.sh first)"
    [ -f "$ENV_FILE" ] || die "config not found: $ENV_FILE"
    if [ "$LIORA_BACKEND" = "systemd" ]; then
        svc start && log "started (systemd)"
    else
        pid_running && die "already running (pid $(cat "$PID_FILE"))"
        # Load .env without eval: only KEY=VALUE lines, comments skipped.
        while IFS='=' read -r k v; do
            case "$k" in ''|\#*) continue ;; esac
            case "$k" in *[!A-Za-z0-9_]*|'') continue ;; esac
            export "$k=$v"
        done < "$ENV_FILE"
        export LIORA_DATABASE_DIR="${LIORA_DATABASE_DIR:-$DATA_DIR}"
        nohup "$BIN" >>"$LOG_FILE" 2>&1 &
        echo $! > "$PID_FILE"
        log "started (pid $(cat "$PID_FILE")), logs: $LOG_FILE"
    fi
}

do_stop() {
    detect_backend
    if [ "$LIORA_BACKEND" = "systemd" ]; then
        svc stop && log "stopped (systemd)"
    else
        pid_running || { log "not running"; return 0; }
        kill -TERM "$(cat "$PID_FILE")" 2>/dev/null || true
        for _ in $(seq 1 30); do pid_running || break; sleep 1; done
        pid_running && kill -KILL "$(cat "$PID_FILE")" 2>/dev/null || true
        rm -f "$PID_FILE"
        log "stopped"
    fi
}

do_status() {
    detect_backend
    if [ "$LIORA_BACKEND" = "systemd" ]; then
        svc is-active && { log "active (systemd)"; return 0; } || { log "inactive"; return 1; }
    else
        if pid_running; then log "active (pid $(cat "$PID_FILE"))"; return 0
        else log "inactive"; return 1; fi
    fi
}

do_logs() {
    detect_backend
    if [ "$LIORA_BACKEND" = "systemd" ]; then
        $SUDO journalctl -u "$SERVICE_NAME" -f
    else
        [ -f "$LOG_FILE" ] || die "no log file at $LOG_FILE"
        tail -f "$LOG_FILE"
    fi
}

do_tail() {
    local n="${1:-50}"
    detect_backend
    if [ "$LIORA_BACKEND" = "systemd" ]; then
        $SUDO journalctl -u "$SERVICE_NAME" -n "$n" --no-pager
    else
        [ -f "$LOG_FILE" ] || die "no log file at $LOG_FILE"
        tail -n "$n" "$LOG_FILE"
    fi
}

do_doctor() {
    detect_backend
    log "install dir : $LIORA_DIR"
    [ -x "$BIN" ] && log "binary      : OK ($BIN)" || warn "binary missing: $BIN"
    [ -f "$ENV_FILE" ] && log "config      : OK ($ENV_FILE, $(stat -c '%a' "$ENV_FILE"))" || warn "config missing: $ENV_FILE"
    [ -d "$DATA_DIR" ] && log "data dir    : OK ($DATA_DIR, $(stat -c '%a' "$DATA_DIR"))" || warn "data dir missing: $DATA_DIR"
    for db in whatsapp.db liora.db; do
        [ -f "$DATA_DIR/$db" ] && log "database    : $db present ($(stat -c '%s' "$DATA_DIR/$db") bytes)" || log "database    : $db not created yet (created on first start)"
    done
    if [ "$LIORA_BACKEND" = "systemd" ]; then
        svc is-active >/dev/null 2>&1 && log "service     : active" || log "service     : inactive"
    else
        pid_running && log "process     : running (pid $(cat "$PID_FILE"))" || log "process     : not running"
    fi
    log "offline dry-run check:"
    LIORA_DRY_RUN=1 LIORA_DATABASE_DIR="$DATA_DIR" "$BIN" >/dev/null 2>&1 && log "  dry-run   : OK" || warn "  dry-run   : FAILED"
}

do_backup() {
    [ -d "$DATA_DIR" ] || die "nothing to back up: $DATA_DIR missing"
    mkdir -p "$BACKUP_DIR"
    local stamp out
    stamp="$(date -u +%Y%m%dT%H%M%SZ)"
    out="$BACKUP_DIR/liora-backup-$stamp.tar.gz"
    tar -C "$LIORA_DIR" -czf "$out" .env data
    chmod 0600 "$out"
    log "backup written: $out"
}

do_restore() {
    local file="${1:?restore needs a backup file path}"
    [ -f "$file" ] || die "backup not found: $file"
    confirm "Restore $file into $LIORA_DIR? This overwrites .env and data/" || die "aborted"
    tar -C "$LIORA_DIR" -xzf "$file"
    chmod 0600 "$ENV_FILE" 2>/dev/null || true
    log "restored into $LIORA_DIR — restart the service"
}

do_update() {
    local ref="${1:-main}"
    local src="$LIORA_DIR/src"
    [ -d "$src/.git" ] || die "no source checkout at $src (source-mode install required for update)"
    do_stop || true
    git -C "$src" fetch --quiet origin
    git -C "$src" checkout --quiet "$ref"
    export PATH="$HOME/.cargo/bin:$PATH"
    command -v cargo >/dev/null 2>&1 || die "cargo not found; install the Rust toolchain first"
    do_backup
    cargo build --release --locked --manifest-path "$src/apps/bot-rs/Cargo.toml"
    local bak="$BACKUP_DIR/bin-$(date -u +%Y%m%dT%H%M%SZ)"
    mkdir -p "$bak"
    [ -x "$BIN" ] && cp -a "$BIN" "$bak/liora-bot-rs"   # rollback copy
    install -m 0755 "$src/apps/bot-rs/target/release/liora-bot-rs" "$BIN"
    if LIORA_DRY_RUN=1 LIORA_DATABASE_DIR="$DATA_DIR" "$BIN" >/dev/null 2>&1; then
        log "update OK (previous binary kept at $bak for rollback)"
        do_start
    else
        warn "new binary failed dry-run — rolling back"
        [ -x "$bak/liora-bot-rs" ] && install -m 0755 "$bak/liora-bot-rs" "$BIN"
        do_start || true
        die "update rolled back"
    fi
}

confirm() {
    [ "${LIORA_YES:-0}" = 1 ] && return 0
    local reply
    printf '[liora-ctl] %s [y/N] ' "$1"
    read -r reply || reply=""
    case "$reply" in y|Y|yes|YES) return 0 ;; *) return 1 ;; esac
}

do_uninstall() {
    detect_backend
    log "This removes the binary, service unit, and scripts."
    log "It will NOT delete $DATA_DIR (databases/session) or $ENV_FILE unless you pass --purge-data."
    confirm "Uninstall Liora Rust from $LIORA_DIR?" || die "aborted"
    if [ "$LIORA_BACKEND" = "systemd" ]; then
        $SUDO systemctl disable --now "$SERVICE_NAME" 2>/dev/null || true
        $SUDO rm -f "/etc/systemd/system/${SERVICE_NAME}.service"
        $SUDO systemctl daemon-reload
    else
        do_stop || true
    fi
    $SUDO rm -rf "$LIORA_DIR/bin" "$LIORA_DIR/src"
    if [ "${1:-}" = "--purge-data" ]; then
        confirm "Really DELETE databases/session/credentials in $DATA_DIR and $ENV_FILE?" || die "aborted"
        $SUDO rm -rf "$DATA_DIR" "$ENV_FILE"
    fi
    log "uninstalled (data preserved unless --purge-data was confirmed)"
}

show_help() {
    cat <<'EOFHELP'
liora-ctl — manage the Liora Rust runtime

  start                 Start the bot (systemd service or native PID-file mode)
  stop                  Stop the bot gracefully (SIGTERM, waits, then SIGKILL)
  restart               stop + start
  status                Show whether the bot is running
  logs                  Follow logs (journalctl or native log file)
  tail [N]              Show last N log lines (default 50)
  update [REF]          Back up, rebuild from source ref, verify, swap binary (rollback on failure)
  doctor                Check binary, config, data dir, databases, service, offline dry-run
  backup                Tar .env + data/ into backups/ (0600)
  restore <file>        Restore a backup (asks for confirmation)
  uninstall [--purge-data]  Remove binary/service; data kept unless --purge-data confirmed

Environment: LIORA_DIR (default /opt/liora, fallback ~/liora), LIORA_BACKEND
(auto|systemd|native), LIORA_SERVICE_NAME, LIORA_YES=1 to skip confirmations.
EOFHELP
}

case "${1:-help}" in
    start) do_start ;;
    stop) do_stop ;;
    restart) do_stop || true; do_start ;;
    status) do_status ;;
    logs) do_logs ;;
    tail) do_tail "${2:-50}" ;;
    update) do_update "${2:-main}" ;;
    doctor) do_doctor ;;
    backup) do_backup ;;
    restore) do_restore "${2:-}" ;;
    uninstall) do_uninstall "${2:-}" ;;
    help|--help|-h|*) show_help ;;
esac
