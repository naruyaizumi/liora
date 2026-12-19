
#!/bin/bash
# Systemd Service Management

create_service() {
    echo ""
    echo -e "${BOLD}${CYAN} ✦ Service Creation ✦ ${RESET}"
    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"
    echo -e "${DIM}Create and configure systemd service for Liora.${RESET}"
    echo ""

    info "Detecting Node.js executable..."

    local NODE_BIN
    NODE_BIN="$(command -v node 2>/dev/null || true)"

    if [[ -z "$NODE_BIN" || ! -x "$NODE_BIN" ]]; then
        error "Node.js executable not found."
        exit 1
    fi

    if [[ "$NODE_BIN" != /* ]]; then
        error "Node.js executable must resolve to an absolute path: ${NODE_BIN}"
        exit 1
    fi

    local NODE_BIN_DIR
    NODE_BIN_DIR="${NODE_BIN%/*}"

    local NODE_VERSION
    NODE_VERSION="$("$NODE_BIN" --version)" || {
        error "Failed to execute Node.js."
        exit 1
    }

    log "Node.js: ${CYAN}${NODE_VERSION}${RESET}"
    log "Executable: ${DIM}${NODE_BIN}${RESET}"

    mkdir -p "$WORK_DIR/logs"

    info "Creating systemd service..."
    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"

    cat > "$SYSTEMD_SERVICE" <<EOF
[Unit]
Description=Liora WhatsApp Bot
Documentation=https://github.com/naruyaizumi/liora
Wants=network-online.target
After=network-online.target
AssertPathExists=${WORK_DIR}
AssertPathExists=${NODE_BIN}
AssertFileNotEmpty=${WORK_DIR}/.env
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
Type=exec
User=root
Group=root
WorkingDirectory=${WORK_DIR}
ExecStart=${NODE_BIN} --expose-gc --heapsnapshot-signal=SIGUSR2 --enable-source-maps src/main.js
ExecReload=/bin/kill -HUP \$MAINPID
Restart=always
RestartSec=5
RestartSteps=4
RestartMaxDelaySec=60
KillMode=mixed
KillSignal=SIGINT
TimeoutStopSec=60
TimeoutStartSec=30
SuccessExitStatus=0 130 143 SIGINT SIGTERM

MemoryHigh=300M
MemoryMax=350M
MemorySwapMax=256M
CPUWeight=100
CPUQuota=200%
TasksMax=4096
LimitNOFILE=262144
LimitNPROC=4096
LimitCORE=0

NoNewPrivileges=no
ProtectSystem=no
ProtectHome=no
PrivateTmp=no
PrivateDevices=no
RestrictNamespaces=no
RestrictSUIDSGID=no
RestrictRealtime=no
SystemCallFilter=
SystemCallArchitectures=native
ReadWritePaths=${WORK_DIR}
ReadOnlyPaths=

EnvironmentFile=${WORK_DIR}/.env
Environment=NODE_ENV=production
Environment=TZ=Asia/Jakarta
Environment=PATH=${NODE_BIN_DIR}:/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin
Environment=NODE_OPTIONS=--max-old-space-size=192
Environment=UV_THREADPOOL_SIZE=8
Environment=MALLOC_ARENA_MAX=2

StandardOutput=journal
StandardError=journal
SyslogIdentifier=liora-bot

[Install]
WantedBy=multi-user.target
EOF

    if [[ ! -s "$SYSTEMD_SERVICE" ]]; then
        error "Failed to create systemd service file."
        exit 1
    fi

    systemctl daemon-reload || {
        error "Failed to reload systemd."
        exit 1
    }

    systemctl enable "$SERVICE_NAME" || {
        error "Failed to enable service."
        exit 1
    }

    log "Systemd service created and enabled."
    echo ""

    info "Creating health monitor script..."
    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"

    cat > "$WORK_DIR/monitor.sh" <<EOF
#!/bin/bash

LOG_FILE="${WORK_DIR}/logs/monitor.log"
SERVICE_NAME="${SERVICE_NAME}"

log_msg() {
    echo "[\$(date '+%Y-%m-%d %H:%M:%S')] \$1" >> "\$LOG_FILE"
}

check_service() {
    systemctl is-active --quiet "\$SERVICE_NAME" 2>/dev/null
}

if ! check_service; then
    log_msg "Service down, attempting restart..."
    systemctl restart "\$SERVICE_NAME" >> "\$LOG_FILE" 2>&1
fi

if command -v free &>/dev/null; then
    MEM=\$(free -m | awk 'NR==2 {printf "%.0f", \$3*100/\$2}')

    if [[ -n "\$MEM" && "\$MEM" -gt 85 ]]; then
        log_msg "High memory usage: \${MEM}%"
    fi
fi

if [[ -d "${WORK_DIR}" ]]; then
    DISK=\$(df -h "${WORK_DIR}" 2>/dev/null | awk 'NR==2 {print \$5}' | tr -d '%')

    if [[ -n "\$DISK" && "\$DISK" -gt 90 ]]; then
        log_msg "High disk usage: \${DISK}%"
    fi
fi
EOF

    chmod +x "$WORK_DIR/monitor.sh"

    log "Health monitor created: ${DIM}${WORK_DIR}/monitor.sh${RESET}"

    echo ""
}
