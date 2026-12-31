#!/usr/bin/env bash

LIORA_SERVICE_LOADED=1

SYSTEMD_VERSION=""
SERVICE_FILE=""
LAUNCHD_LABEL=""
SERVICE_DESC="Liora WhatsApp Bot"
RUN_SH=""
SUP_SH=""
PID_FILE=""
CHILD_FILE=""
LOG_FILE=""
BOOT_FILE=""

svc_paths() {
    RUN_SH="$STATE_DIR/run.sh"
    SUP_SH="$STATE_DIR/supervisor.sh"
    PID_FILE="$STATE_DIR/${SERVICE_NAME}.pid"
    CHILD_FILE="$STATE_DIR/${SERVICE_NAME}.child"
    LOG_FILE="$WORK_DIR/logs/${SERVICE_NAME}.log"
    LAUNCHD_LABEL="com.naruyaizumi.${SERVICE_NAME}"
    BOOT_FILE="$USER_HOME/.termux/boot/${SERVICE_NAME}"
    case "$SERVICE_BACKEND" in
        systemd) SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service" ;;
        systemd-user) SERVICE_FILE="$USER_HOME/.config/systemd/user/${SERVICE_NAME}.service" ;;
        launchd) SERVICE_FILE="$USER_HOME/Library/LaunchAgents/${LAUNCHD_LABEL}.plist" ;;
        *) SERVICE_FILE="" ;;
    esac
}

detect_service_backend() {
    if [ -n "${LIORA_BACKEND:-}" ]; then
        case "$LIORA_BACKEND" in
            systemd | systemd-user | launchd | native) SERVICE_BACKEND="$LIORA_BACKEND"; return 0 ;;
            *) die "Unknown backend '${LIORA_BACKEND}'. Use systemd, systemd-user, launchd or native." ;;
        esac
    fi
    SERVICE_BACKEND="native"
    case "$OS_KIND" in
        linux)
            if [ "$IS_TERMUX" != 1 ] && has_cmd systemctl && [ -d /run/systemd/system ]; then
                if [ "$IS_ROOT" = 1 ]; then
                    SERVICE_BACKEND="systemd"
                elif systemctl --user show-environment >/dev/null 2>&1; then
                    SERVICE_BACKEND="systemd-user"
                fi
            fi
            ;;
        macos)
            if has_cmd launchctl; then SERVICE_BACKEND="launchd"; fi
            ;;
    esac
}

backend_label() {
    case "$SERVICE_BACKEND" in
        systemd) printf '%s' "systemd (system service)" ;;
        systemd-user) printf '%s' "systemd (user service)" ;;
        launchd) printf '%s' "launchd (LaunchAgent)" ;;
        *) printf '%s' "native supervisor (pidfile + auto-restart)" ;;
    esac
}

sctl() {
    if [ "$SERVICE_BACKEND" = systemd-user ]; then
        systemctl --user "$@"
    else
        run_priv systemctl "$@"
    fi
}

jctl() {
    if [ "$SERVICE_BACKEND" = systemd-user ]; then
        journalctl --user "$@"
    else
        run_priv journalctl "$@"
    fi
}

unit_quote() {
    local v="${1//%/%%}"
    case "$v" in
        *[[:space:]]*) printf '"%s"' "$v" ;;
        *) printf '%s' "$v" ;;
    esac
}

render_systemd_unit() {
    local sv="${SYSTEMD_VERSION:-0}" user_mode=0 target="multi-user.target" exec_line flag cores_quota
    if [ "$SERVICE_BACKEND" = systemd-user ]; then
        user_mode=1
        target="default.target"
    fi
    exec_line="$(unit_quote "$NODE_BIN")"
    for flag in $NODE_FLAGS; do exec_line="$exec_line $flag"; done
    exec_line="$exec_line $(unit_quote "$ENTRY")"

    {
        printf '%s\n' "[Unit]" "Description=${SERVICE_DESC}" "Documentation=${REPO_URL%.git}"
        if [ "$user_mode" = 0 ]; then printf '%s\n' "Wants=network-online.target" "After=network-online.target"; fi
        printf '%s\n' "AssertPathExists=${WORK_DIR}" "AssertPathExists=${NODE_BIN}" "AssertFileNotEmpty=${WORK_DIR}/.env"
        if [ "$sv" -ge 230 ]; then printf '%s\n' "StartLimitIntervalSec=60" "StartLimitBurst=5"; fi

        printf '%s\n' "[Service]"
        if [ "$sv" -ge 240 ]; then printf '%s\n' "Type=exec"; else printf '%s\n' "Type=simple"; fi
        if [ "$user_mode" = 0 ] && [ "$IS_ROOT" != 1 ]; then printf '%s\n' "User=$(id -un)"; fi
        printf '%s\n' "WorkingDirectory=${WORK_DIR}" "ExecStart=${exec_line}"
        printf '%s\n' 'ExecReload=/usr/bin/env kill -HUP $MAINPID'
        printf '%s\n' "Restart=always" "RestartSec=5"
        if [ "$sv" -ge 254 ]; then printf '%s\n' "RestartSteps=4" "RestartMaxDelaySec=60"; fi
        printf '%s\n' "KillMode=mixed" "KillSignal=SIGINT" "TimeoutStopSec=60" "TimeoutStartSec=30" "SuccessExitStatus=0 130 143 SIGINT SIGTERM"

        if [ "$user_mode" = 0 ]; then
            printf '%s\n' "CPUWeight=100" "TasksMax=4096"
            if [ "$sv" -ge 231 ]; then printf '%s\n' "MemoryHigh=${MEM_HIGH_MB}M" "MemoryMax=${MEM_MAX_MB}M"; fi
            if [ "$sv" -ge 232 ]; then printf '%s\n' "MemorySwapMax=256M"; fi
            cores_quota=$((CPU_CORES > 2 ? 200 : CPU_CORES * 100))
            printf '%s\n' "CPUQuota=${cores_quota}%"
            if [ "$IS_CONTAINER" != 1 ]; then printf '%s\n' "LimitNOFILE=262144" "LimitNPROC=4096" "LimitCORE=0"; fi
        fi

        printf '%s\n' "EnvironmentFile=${WORK_DIR}/.env" "Environment=NODE_ENV=production" "Environment=TZ=${TZ_VALUE}"
        printf '%s\n' "Environment=\"PATH=${NODE_BIN_DIR}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\""
        printf '%s\n' "Environment=NODE_OPTIONS=--max-old-space-size=${HEAP_MB}" "Environment=UV_THREADPOOL_SIZE=8" "Environment=MALLOC_ARENA_MAX=2"
        printf '%s\n' "StandardOutput=journal" "StandardError=journal" "SyslogIdentifier=${SERVICE_NAME}-bot"

        printf '%s\n' "[Install]" "WantedBy=${target}"
    }
}

xml_escape() {
    printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'
}

render_plist() {
    printf '%s\n' \
        '<?xml version="1.0" encoding="UTF-8"?>' \
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">' \
        '<plist version="1.0">' \
        '<dict>' \
        "<key>Label</key><string>$(xml_escape "$LAUNCHD_LABEL")</string>" \
        "<key>ProgramArguments</key><array><string>$(xml_escape "$RUN_SH")</string></array>" \
        "<key>WorkingDirectory</key><string>$(xml_escape "$WORK_DIR")</string>" \
        '<key>RunAtLoad</key><true/>' \
        '<key>KeepAlive</key><true/>' \
        '<key>ThrottleInterval</key><integer>5</integer>' \
        '<key>ProcessType</key><string>Background</string>' \
        "<key>StandardOutPath</key><string>$(xml_escape "$LOG_FILE")</string>" \
        "<key>StandardErrorPath</key><string>$(xml_escape "$LOG_FILE")</string>" \
        '</dict>' \
        '</plist>'
}

write_run_script() {
    mkdir -p "$STATE_DIR"
    local flag
    {
        printf '#!%s\n' "$BASH_BIN"
        printf 'cd %q || exit 1\n' "$WORK_DIR"
        cat <<'EOFLOADER'
if [ -f ./.env ]; then
    while IFS= read -r line || [ -n "$line" ]; do
        line="${line%$'\r'}"
        case "$line" in '' | '#'*) continue ;; esac
        key="${line%%=*}"
        val="${line#*=}"
        key="${key#export }"
        key="${key//[[:space:]]/}"
        [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
        if [[ "$val" == \"*\" && ${#val} -ge 2 ]]; then
            val="${val:1:${#val}-2}"
            val="${val//\\\"/\"}"
            val="${val//\\\\/\\}"
        elif [[ "$val" == \'*\' && ${#val} -ge 2 ]]; then
            val="${val:1:${#val}-2}"
        fi
        export "$key=$val"
    done <./.env
fi
EOFLOADER
        printf 'export NODE_ENV=production\n'
        printf 'export TZ=%q\n' "$TZ_VALUE"
        printf 'export UV_THREADPOOL_SIZE=8\n'
        printf 'export MALLOC_ARENA_MAX=2\n'
        printf 'export NODE_OPTIONS=%q\n' "--max-old-space-size=${HEAP_MB}"
        printf 'export PATH=%q:"$PATH"\n' "$NODE_BIN_DIR"
        printf 'exec %q' "$NODE_BIN"
        for flag in $NODE_FLAGS; do printf ' %q' "$flag"; done
        printf ' %q "$@"\n' "$ENTRY"
    } >"$RUN_SH"
    chmod 755 "$RUN_SH"
}

write_supervisor() {
    mkdir -p "$STATE_DIR"
    {
        printf '#!%s\n' "$BASH_BIN"
        printf 'RUN_SH=%q\n' "$RUN_SH"
        printf 'PID_FILE=%q\n' "$PID_FILE"
        printf 'CHILD_FILE=%q\n' "$CHILD_FILE"
        printf 'LOG_FILE=%q\n' "$LOG_FILE"
        cat <<'EOFSUP'
MAX_LOG_KB="${LIORA_MAX_LOG_KB:-10240}"
STOP_TIMEOUT=60
set -u
mkdir -p "$(dirname "$LOG_FILE")" "$(dirname "$PID_FILE")"
echo $$ >"$PID_FILE"
stopping=0
child=""
watchdog=""
note() { printf '[%s] [supervisor] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" >>"$LOG_FILE"; }
cleanup() { rm -f "$PID_FILE" "$CHILD_FILE"; }
trap cleanup EXIT
on_stop() {
    stopping=1
    if [ -n "$child" ] && kill -0 "$child" 2>/dev/null; then
        kill -INT "$child" 2>/dev/null
        ( sleep "$STOP_TIMEOUT"; kill -KILL "$child" 2>/dev/null ) &
        watchdog=$!
    fi
}
trap on_stop TERM INT HUP
rotate_log() {
    [ -f "$LOG_FILE" ] || return 0
    local kb=$(( $(wc -c <"$LOG_FILE") / 1024 ))
    if [ "$kb" -ge "$MAX_LOG_KB" ]; then mv -f "$LOG_FILE" "$LOG_FILE.1"; fi
}
delay=5
while [ "$stopping" = 0 ]; do
    rotate_log
    started=$(date +%s)
    "$RUN_SH" >>"$LOG_FILE" 2>&1 &
    child=$!
    echo "$child" >"$CHILD_FILE"
    note "started pid $child"
    code=0
    while :; do
        wait "$child"
        code=$?
        kill -0 "$child" 2>/dev/null || break
    done
    if [ -n "$watchdog" ]; then kill "$watchdog" 2>/dev/null; watchdog=""; fi
    child=""
    rm -f "$CHILD_FILE"
    if [ "$stopping" = 1 ]; then break; fi
    ran=$(( $(date +%s) - started ))
    if [ "$ran" -ge 60 ]; then delay=5; fi
    note "exited with code $code, restarting in ${delay}s"
    sleep "$delay" &
    wait $!
    delay=$(( delay * 2 ))
    if [ "$delay" -gt 60 ]; then delay=60; fi
done
note "stopped"
EOFSUP
    } >"$SUP_SH"
    chmod 755 "$SUP_SH"
}

install_unit_file() {
    local src="$1" dest="$2" priv="$3"
    if [ "$priv" = 1 ]; then
        run_priv mkdir -p "$(dirname "$dest")"
        run_priv cp "$src" "$dest"
        run_priv chmod 644 "$dest"
    else
        mkdir -p "$(dirname "$dest")"
        cp "$src" "$dest"
        chmod 644 "$dest"
    fi
}

svc_install() {
    svc_paths
    mkdir -p "$WORK_DIR/logs" "$STATE_DIR"
    write_run_script
    local tmp

    case "$SERVICE_BACKEND" in
        systemd | systemd-user)
            SYSTEMD_VERSION="$(systemctl --version 2>/dev/null | awk 'NR==1 {print $2}' | tr -cd '0-9')"
            SYSTEMD_VERSION="${SYSTEMD_VERSION:-0}"
            tmp="$(mk_tmp)"
            render_systemd_unit >"$tmp"
            if [ "$SERVICE_BACKEND" = systemd ]; then install_unit_file "$tmp" "$SERVICE_FILE" 1; else install_unit_file "$tmp" "$SERVICE_FILE" 0; fi
            rm -f "$tmp"
            sctl daemon-reload || die "Failed to reload systemd."
            sctl enable "$SERVICE_NAME" >/dev/null 2>&1 || die "Failed to enable service."
            if [ "$SERVICE_BACKEND" = systemd-user ] && has_cmd loginctl; then
                if ! loginctl enable-linger "$(id -un)" >/dev/null 2>&1 && ! run_priv loginctl enable-linger "$(id -un)" >/dev/null 2>&1; then
                    warn "Could not enable lingering; the bot may stop when you log out."
                fi
            fi
            ;;
        launchd)
            tmp="$(mk_tmp)"
            render_plist >"$tmp"
            if has_cmd plutil && ! plutil -lint "$tmp" >/dev/null 2>&1; then
                rm -f "$tmp"
                die "Generated launchd plist is invalid."
            fi
            install_unit_file "$tmp" "$SERVICE_FILE" 0
            rm -f "$tmp"
            ;;
        native)
            write_supervisor
            if [ "$IS_TERMUX" = 1 ]; then
                mkdir -p "$(dirname "$BOOT_FILE")"
                printf '%s\n' "#!${BASH_BIN}" "termux-wake-lock 2>/dev/null" "exec ${CLI_PATH:-$CLI_NAME} start" >"$BOOT_FILE"
                chmod 755 "$BOOT_FILE"
            fi
            ;;
    esac
}

native_pid() {
    if [ -f "$PID_FILE" ]; then cat "$PID_FILE" 2>/dev/null || true; fi
}

native_active() {
    local p
    p="$(native_pid)"
    [ -n "$p" ] && kill -0 "$p" 2>/dev/null
}

launchd_domain() { printf 'gui/%s' "$(id -u)"; }
launchd_loaded() { launchctl print "$(launchd_domain)/${LAUNCHD_LABEL}" >/dev/null 2>&1; }

svc_is_active() {
    svc_paths
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) sctl is-active --quiet "$SERVICE_NAME" 2>/dev/null ;;
        launchd) launchd_loaded && launchctl print "$(launchd_domain)/${LAUNCHD_LABEL}" 2>/dev/null | grep -q 'state = running' ;;
        *) native_active ;;
    esac
}

svc_start() {
    svc_paths
    mkdir -p "$WORK_DIR/logs"
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) sctl start "$SERVICE_NAME" ;;
        launchd)
            if launchd_loaded; then
                launchctl kickstart "$(launchd_domain)/${LAUNCHD_LABEL}"
            else
                launchctl bootstrap "$(launchd_domain)" "$SERVICE_FILE"
            fi
            ;;
        *)
            if native_active; then return 0; fi
            if [ "$IS_TERMUX" = 1 ] && has_cmd termux-wake-lock; then termux-wake-lock 2>/dev/null || true; fi
            rm -f "$PID_FILE"
            if has_cmd setsid; then
                setsid nohup "$SUP_SH" >/dev/null 2>&1 </dev/null &
            else
                nohup "$SUP_SH" >/dev/null 2>&1 </dev/null &
            fi
            disown 2>/dev/null || true
            local i=0
            while [ "$i" -lt 50 ]; do
                if native_active; then return 0; fi
                sleep 0.1
                i=$((i + 1))
            done
            error "Supervisor did not start. Check ${LOG_FILE}."
            return 1
            ;;
    esac
}

svc_stop() {
    svc_paths
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) sctl stop "$SERVICE_NAME" ;;
        launchd)
            if launchd_loaded; then launchctl bootout "$(launchd_domain)/${LAUNCHD_LABEL}"; fi
            ;;
        *)
            if ! native_active; then
                rm -f "$PID_FILE" "$CHILD_FILE"
                return 0
            fi
            local p i=0
            p="$(native_pid)"
            kill -TERM "$p" 2>/dev/null || true
            while kill -0 "$p" 2>/dev/null && [ "$i" -lt 75 ]; do
                sleep 1
                i=$((i + 1))
            done
            if kill -0 "$p" 2>/dev/null; then
                kill -KILL "$p" 2>/dev/null || true
                if [ -f "$CHILD_FILE" ]; then kill -KILL "$(cat "$CHILD_FILE")" 2>/dev/null || true; fi
            fi
            rm -f "$PID_FILE" "$CHILD_FILE"
            ;;
    esac
}

svc_restart() {
    svc_paths
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) sctl restart "$SERVICE_NAME" ;;
        launchd)
            if launchd_loaded; then
                launchctl kickstart -k "$(launchd_domain)/${LAUNCHD_LABEL}"
            else
                svc_start
            fi
            ;;
        *)
            svc_stop
            svc_start
            ;;
    esac
}

svc_pid() {
    svc_paths
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) sctl show -p MainPID "$SERVICE_NAME" 2>/dev/null | sed 's/.*=//' ;;
        launchd) launchctl list "$LAUNCHD_LABEL" 2>/dev/null | awk -F' = ' '/"PID"/ {gsub(";", "", $2); print $2}' ;;
        *)
            if [ -f "$CHILD_FILE" ]; then cat "$CHILD_FILE"; fi
            ;;
    esac
}

svc_status() {
    svc_paths
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) sctl status "$SERVICE_NAME" --no-pager -l ;;
        launchd)
            if launchd_loaded; then launchctl print "$(launchd_domain)/${LAUNCHD_LABEL}" | head -n 25; else say "${LAUNCHD_LABEL}: not loaded"; fi
            ;;
        *)
            if native_active; then
                local cp
                cp="$(svc_pid || true)"
                say "${GREEN}●${RESET} ${SERVICE_NAME} - native supervisor"
                say "   Status : running (supervisor $(native_pid), bot ${cp:-starting})"
                if [ -n "$cp" ]; then say "   Uptime : $(ps -o etime= -p "$cp" 2>/dev/null | tr -d ' ' || echo unknown)"; fi
            else
                say "${RED}●${RESET} ${SERVICE_NAME} - native supervisor"
                say "   Status : stopped"
            fi
            say "   Log    : ${LOG_FILE}"
            ;;
    esac
}

svc_logs_follow() {
    svc_paths
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) jctl -u "$SERVICE_NAME" -f -o cat ;;
        *)
            mkdir -p "$(dirname "$LOG_FILE")"
            touch "$LOG_FILE"
            tail -n 50 -F "$LOG_FILE"
            ;;
    esac
}

svc_logs_tail() {
    svc_paths
    case "$SERVICE_BACKEND" in
        systemd | systemd-user) jctl -u "$SERVICE_NAME" -n "$1" --no-pager ;;
        *)
            if [ -f "$LOG_FILE" ]; then tail -n "$1" "$LOG_FILE"; else warn "No log file yet: ${LOG_FILE}"; fi
            ;;
    esac
}

svc_remove() {
    svc_paths
    case "$SERVICE_BACKEND" in
        systemd | systemd-user)
            sctl disable "$SERVICE_NAME" >/dev/null 2>&1 || true
            if [ "$SERVICE_BACKEND" = systemd ]; then run_priv rm -f "$SERVICE_FILE"; else rm -f "$SERVICE_FILE"; fi
            sctl daemon-reload >/dev/null 2>&1 || true
            ;;
        launchd)
            if launchd_loaded; then launchctl bootout "$(launchd_domain)/${LAUNCHD_LABEL}" || true; fi
            rm -f "$SERVICE_FILE"
            ;;
        *)
            rm -f "$SUP_SH" "$PID_FILE" "$CHILD_FILE" "$BOOT_FILE"
            ;;
    esac
    rm -f "$RUN_SH"
}

refresh_service() {
    detect_entry "$WORK_DIR" || warn "Could not determine the entry file; keeping ${ENTRY:-none}."
    prepare_runtime
    svc_install
    write_state
}

write_monitor_script() {
    {
        printf '#!%s\n' "$BASH_BIN"
        printf 'exec %q monitor\n' "$CLI_PATH"
    } >"$WORK_DIR/monitor.sh"
    chmod 755 "$WORK_DIR/monitor.sh"
}

create_service() {
    header "Service Creation" "Create and configure the background service for Liora."

    detect_service_backend
    svc_paths
    info "Service backend: ${CYAN}$(backend_label)${RESET}"

    if [ "$IS_ROOT" != 1 ] && [ "$SERVICE_BACKEND" = systemd ] && [ "$PRIV_OK" != 1 ]; then
        die "The systemd backend needs root, sudo or doas."
    fi

    if [ -z "$NODE_BIN" ]; then select_node || die "Node.js executable not found."; fi
    if ! detect_entry "$WORK_DIR"; then die "Could not find the bot entry file (apps/bot/src/main.ts or apps/bot/package.json main)."; fi
    prepare_runtime

    log "Node.js: ${CYAN}${NODE_VERSION}${RESET} ${DIM}${NODE_BIN}${RESET}"
    log "Entry: ${CYAN}${ENTRY}${RESET}  Heap: ${CYAN}${HEAP_MB}MB${RESET}  Timezone: ${CYAN}${TZ_VALUE}${RESET}"
    if [ -n "$NODE_FLAGS" ]; then log "Node flags: ${DIM}${NODE_FLAGS}${RESET}"; fi

    svc_install
    write_state
    log "Service created: ${DIM}${SERVICE_FILE:-$SUP_SH}${RESET}"
    echo ""
}
