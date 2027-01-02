#!/usr/bin/env bash
# =====================================================================
# Liora installer — production installs download a verified prebuilt binary.
#
# Usage (after this script is published at an official URL):
#   curl -fsSL <official-install-url> | bash
# Local:  bash install.sh [options]
#
# Modes:
#   prod   (default) download the official prebuilt release binary for this
#          OS/arch, verify its SHA-256 against the release SHA256SUMS
#          manifest, then install. No Rust toolchain is installed. Fails
#          clearly if no official release exists — never silently compiles.
#   source developer/advanced: clone and build with cargo (installs Rust).
#
# Supported platforms: Linux x86_64/aarch64, macOS x86_64/arm64.
# Windows is not supported. No Bun/Node.js/pnpm is required or installed.
# Idempotent: safe to re-run.
# =====================================================================
set -Eeuo pipefail

LIORA_MODE="${LIORA_MODE:-prod}"
LIORA_DIR="${LIORA_DIR:-}"
LIORA_VERSION="${LIORA_VERSION:-main}"
LIORA_BACKEND="${LIORA_BACKEND:-auto}"   # auto | systemd | native
LIORA_SERVICE_NAME="${LIORA_SERVICE_NAME:-liora}"
LIORA_USER="${LIORA_USER:-liora}"
LIORA_YES="${LIORA_YES:-0}"
LIORA_START="${LIORA_START:-0}"
LIORA_SKIP_DEPS="${LIORA_SKIP_DEPS:-0}"
LIORA_RELEASE_URL="${LIORA_RELEASE_URL:-}"
LIORA_RELEASE_SHA256="${LIORA_RELEASE_SHA256:-}"
# Official release asset endpoint ("latest" or a pinned tag). Overridable only for tests.
LIORA_RELEASE_BASE="${LIORA_RELEASE_BASE:-https://github.com/naruyaizumi/liora/releases/latest/download}"
LIORA_RELEASE_TAG="${LIORA_RELEASE_TAG:-}"
REPO_URL="https://github.com/naruyaizumi/liora.git"
KERNEL="$(uname -s)"
ARCH="$(uname -m)"
RUST_MIN_MAJOR=1
RUST_MIN_MINOR=95

log()  { printf '[liora-install] %s\n' "$*"; }
warn() { printf '[liora-install] WARN: %s\n' "$*" >&2; }
die()  { printf '[liora-install] ERROR: %s\n' "$*" >&2; exit 1; }

usage() {
    cat <<'EOFUSAGE'
Liora Rust installer

Usage: bash install.sh [options]

  -y, --yes                 Accept defaults, skip confirmations
  --mode MODE               prod (default: verified prebuilt binary) | source (build with cargo)
  --dir PATH                Install directory (default: /opt/liora as root, ~/liora otherwise)
  --version REF             Git ref for source mode (default: main)
  --backend NAME            auto | systemd | launchd | native (Linux: systemd; macOS: launchd; native = PID file)
  --user NAME               Dedicated service user (default: liora; created when root)
  --start                   Enable+start the service after install (asks unless -y)
  --skip-deps               Do not install system packages
  --release-url URL         Verified release binary URL (prod mode, with --release-sha256)
  --release-sha256 HEX      Expected SHA-256 of the release binary
  -h, --help                Show this help

Environment equivalents: LIORA_MODE, LIORA_DIR, LIORA_VERSION, LIORA_BACKEND,
LIORA_USER, LIORA_YES, LIORA_START, LIORA_SKIP_DEPS, LIORA_RELEASE_URL,
LIORA_RELEASE_SHA256.

Unattended example:
  LIORA_YES=1 LIORA_START=1 bash install.sh
EOFUSAGE
}

parse_args() {
    while [ "$#" -gt 0 ]; do
        case "$1" in
            -y|--yes) LIORA_YES=1 ;;
            --mode) LIORA_MODE="${2:?--mode needs a value}"; shift ;;
            --dir) LIORA_DIR="${2:?--dir needs a value}"; shift ;;
            --version) LIORA_VERSION="${2:?--version needs a value}"; shift ;;
            --backend) LIORA_BACKEND="${2:?--backend needs a value}"; shift ;;
            --user) LIORA_USER="${2:?--user needs a value}"; shift ;;
            --start) LIORA_START=1 ;;
            --skip-deps) LIORA_SKIP_DEPS=1 ;;
            --release-url) LIORA_RELEASE_URL="${2:?--release-url needs a value}"; shift ;;
            --release-sha256) LIORA_RELEASE_SHA256="${2:?--release-sha256 needs a value}"; shift ;;
            -h|--help) usage; exit 0 ;;
            *) printf 'Unknown option: %s\n\n' "$1" >&2; usage >&2; exit 1 ;;
        esac
        shift
    done
}

confirm() {
    [ "$LIORA_YES" = 1 ] && return 0
    local prompt="$1" reply
    printf '[liora-install] %s [y/N] ' "$prompt"
    read -r reply || reply=""
    case "$reply" in y|Y|yes|YES) return 0 ;; *) return 1 ;; esac
}

is_root() { [ "$(id -u)" = 0 ]; }

SUDO=""
if ! is_root; then
    # sudo is only needed for system-wide installs (root paths, systemd).
    # User-local installs (~/liora, native backend) run without it.
    if command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi
fi
need_sudo() { ! is_root && [ -n "$SUDO" ]; }

detect_os() {
    OS_KERNEL="${LIORA_KERNEL_OVERRIDE:-$KERNEL}"
    OS_ARCH="${LIORA_ARCH_OVERRIDE:-$ARCH}"
    case "$OS_KERNEL" in
        Linux)
            . /etc/os-release 2>/dev/null || die "cannot read /etc/os-release"
            case "${ID:-}" in
                ubuntu|debian) OS_FAMILY="debian" ;;
                *) die "unsupported OS '${ID:-unknown}' (supported: Ubuntu, Debian, macOS)" ;;
            esac
            ;;
        Darwin) OS_FAMILY="macos" ;;
        *) die "unsupported operating system '$OS_KERNEL' (supported: Linux, macOS; Windows is not supported)" ;;
    esac
    case "$OS_ARCH" in
        x86_64) ;;
        aarch64|arm64) OS_ARCH="aarch64" ;;
        *) die "unsupported architecture '$OS_ARCH' (supported: x86_64, aarch64)" ;;
    esac
    case "$OS_KERNEL" in
        Linux) RUST_TARGET="${OS_ARCH}-unknown-linux-gnu" ;;
        Darwin) RUST_TARGET="${OS_ARCH}-apple-darwin" ;;
    esac
    log "detected: ${OS_FAMILY} $OS_ARCH ($RUST_TARGET)"
}

# Map OS/arch to the official release artifact name. Pure function so the
# installer test suite can exercise every mapping without real hardware.
artifact_name() {
    local kernel="${1:-$OS_KERNEL}" arch="${2:-$OS_ARCH}"
    case "$arch" in arm64) arch="aarch64" ;; esac
    case "$kernel" in
        Linux)  case "$arch" in x86_64)  echo "liora-linux-x86_64.tar.gz";  return 0 ;;
                           aarch64) echo "liora-linux-aarch64.tar.gz"; return 0 ;;
                           *) return 1 ;; esac ;;
        Darwin) case "$arch" in x86_64)  echo "liora-macos-x86_64.tar.gz";  return 0 ;;
                           aarch64) echo "liora-macos-aarch64.tar.gz"; return 0 ;;
                           *) return 1 ;; esac ;;
        *) return 1 ;;
    esac
}

install_deps() {
    [ "$LIORA_SKIP_DEPS" = 1 ] && { log "skipping dependency installation (--skip-deps)"; return 0; }
    command -v curl >/dev/null 2>&1 || die "curl is required (preinstalled on macOS and most Linux distros)"
    command -v tar >/dev/null 2>&1 || die "tar is required"
    command -v sha256sum >/dev/null 2>&1 || command -v shasum >/dev/null 2>&1 || die "sha256sum or shasum is required"
    if [ "$OS_FAMILY" = "debian" ]; then
        local pkgs=(ca-certificates)
        command -v git >/dev/null 2>&1 || pkgs+=(git)
        log "installing packages: ${pkgs[*]}"
        $SUDO apt-get update -qq
        $SUDO apt-get install -y -qq "${pkgs[@]}"
    fi
    # macOS: curl/tar/shasum ship with the base system; no package manager needed.
}

install_rust_toolchain() {
    if command -v cargo >/dev/null 2>&1; then
        local v major minor
        v="$(cargo --version | awk '{print $2}')"
        major="${v%%.*}"; minor="${v#*.}"; minor="${minor%%.*}"
        if [ "$major" -gt "$RUST_MIN_MAJOR" ] || { [ "$major" = "$RUST_MIN_MAJOR" ] && [ "$minor" -ge "$RUST_MIN_MINOR" ]; }; then
            log "existing Rust $v satisfies >= $RUST_MIN_MAJOR.$RUST_MIN_MINOR"
            return 0
        fi
    fi
    log "installing Rust toolchain (rustup, stable >= $RUST_MIN_MAJOR.$RUST_MIN_MINOR)"
    curl -fsSL https://sh.rustup.rs | sh -s -- -y --default-toolchain stable --profile minimal
    export PATH="$HOME/.cargo/bin:$PATH"
    command -v cargo >/dev/null 2>&1 || die "rustup installation failed"
}

setup_dirs() {
    if [ -z "$LIORA_DIR" ]; then
        if is_root; then LIORA_DIR="/opt/liora"; else LIORA_DIR="$HOME/liora"; fi
    fi
    export LIORA_DIR
    log "install directory: $LIORA_DIR"
    if [ "$LIORA_DIR" = "/opt/liora" ] && need_sudo; then SUDO_MK="$SUDO"; else SUDO_MK=""; fi
    $SUDO_MK mkdir -p "$LIORA_DIR"/{bin,data,backups,src}
    $SUDO_MK chmod 0750 "$LIORA_DIR" "$LIORA_DIR"/{data,backups}
    $SUDO_MK chmod 0755 "$LIORA_DIR"/bin "$LIORA_DIR"/src
    # dedicated service user (system mode only)
    if is_root && [ "$LIORA_BACKEND" != "native" ]; then
        if ! id "$LIORA_USER" >/dev/null 2>&1; then
            $SUDO useradd --system --home "$LIORA_DIR" --shell /usr/sbin/nologin "$LIORA_USER"
            log "created service user '$LIORA_USER'"
        fi
        $SUDO chown -R "$LIORA_USER:$LIORA_USER" "$LIORA_DIR"
    fi
}

setup_env() {
    local env_file="$LIORA_DIR/.env"
    if [ -f "$env_file" ]; then
        log ".env already exists — leaving it untouched"
    else
        local example=""
        local candidate
        # 1) repo checkout next to this script (local clone install)
        # 2) the fetched source checkout (curl | bash or clone install)
        for candidate in \
            "$(dirname "${BASH_SOURCE[0]}")/apps/bot/.env.example" \
            "$LIORA_DIR/src/apps/bot/.env.example"; do
            if [ -f "$candidate" ]; then example="$candidate"; break; fi
        done
        if [ -n "$example" ]; then
            cp "$example" "$env_file"
            log "created $env_file from $example (permissions 0600) — edit it before starting"
        else
            # 3) embedded fallback so a piped `curl | bash` install always works
            warn "no .env.example found on disk — using embedded template"
            cat > "$env_file" <<'EOFENV'
# Liora configuration — generated by install.sh. Keep private; never commit.
# Full reference: apps/bot/.env.example in the repository.
OWNERS=
PAIRING_NUMBER=
PAIRING_CODE=
SELF=
LOG_LEVEL=info
EOFENV
        fi
        chmod 0600 "$env_file"
        log "created $env_file (permissions 0600) — edit it before starting"
    fi
    chmod 0600 "$env_file"
}

validate_env() {
    local env_file="$LIORA_DIR/.env"
    [ -f "$env_file" ] || die "$env_file missing"
    # required for a sane first run; OWNERS may be empty but the key must exist
    grep -qE '^OWNERS=' "$env_file" || warn "OWNERS is not set in $env_file — owner commands will be unavailable"
    log "configuration file present"
}

fetch_source() {
    local src="$LIORA_DIR/src"
    if [ -n "${LIORA_SRC_DIR:-}" ]; then
        log "using local source checkout $LIORA_SRC_DIR"
        mkdir -p "$src"
        cp -a "$LIORA_SRC_DIR/." "$src/"
    elif [ -d "$src/.git" ]; then
        log "updating existing source checkout in $src"
        git -C "$src" fetch --quiet origin
        git -C "$src" checkout --quiet "$LIORA_VERSION" 2>/dev/null || git -C "$src" checkout --quiet FETCH_HEAD
    else
        log "cloning $REPO_URL @ $LIORA_VERSION"
        git clone --quiet --depth 1 --branch "$LIORA_VERSION" "$REPO_URL" "$src" 2>/dev/null \
            || git clone --quiet "$REPO_URL" "$src"
    fi
}

build_from_source() {
    fetch_source
    install_rust_toolchain
    log "building release binary from source (this takes a while)"
    cargo build --release --locked --manifest-path "$LIORA_DIR/src/apps/bot/Cargo.toml"
    $SUDO install -m 0755 "$LIORA_DIR/src/apps/bot/target/release/liora" "$LIORA_DIR/bin/liora"
}

sha256_of() {
    if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print $1}'
    else shasum -a 256 "$1" | awk '{print $1}'; fi
}

verify_sha256() {
    # $1 = file, $2 = expected hex digest
    local actual
    actual="$(sha256_of "$1")"
    [ "$actual" = "$2" ] || die "SHA-256 mismatch for $1 (expected $2, got $actual) — refusing to install an unverified binary"
}

install_release_binary() {
    # Advanced/test override: a direct artifact URL plus its expected checksum.
    [ -n "$LIORA_RELEASE_URL" ] || return 1
    [ -n "$LIORA_RELEASE_SHA256" ] || die "--release-sha256 is required with --release-url (checksum verification is mandatory)"
    local tmp bin
    tmp="$(mktemp -d)"
    bin="$tmp/liora"
    log "downloading release artifact $LIORA_RELEASE_URL"
    curl -fsSL "$LIORA_RELEASE_URL" -o "$bin" || { rm -rf "$tmp"; return 1; }
    verify_sha256 "$bin" "$LIORA_RELEASE_SHA256"
    $SUDO install -m 0755 "$bin" "$LIORA_DIR/bin/liora"
    rm -rf "$tmp"
    return 0
}

release_base_url() {
    if [ -n "$LIORA_RELEASE_TAG" ]; then
        echo "https://github.com/naruyaizumi/liora/releases/download/$LIORA_RELEASE_TAG"
    else
        echo "$LIORA_RELEASE_BASE"
    fi
}

install_prebuilt() {
    # Production path: resolve the official release artifact for this platform,
    # verify it against the release SHA256SUMS manifest, then install.
    local asset base tmp sums expected
    asset="$(artifact_name)" || die "no official prebuilt binary for $OS_KERNEL/$OS_ARCH (supported: Linux x86_64/aarch64, macOS x86_64/arm64). Use --mode source on a supported build host."
    base="$(release_base_url)"
    tmp="$(mktemp -d)"
    log "resolving official release artifact: $asset"
    log "from: $base"
    if ! curl -fsSL --retry 3 --retry-delay 2 "$base/SHA256SUMS" -o "$tmp/SHA256SUMS"; then
        rm -rf "$tmp"
        die "could not download the official SHA256SUMS manifest from $base — no verified release is available. Production installs never compile from source; use --mode source explicitly on a supported host."
    fi
    if ! curl -fsSL --retry 3 --retry-delay 2 "$base/$asset" -o "$tmp/$asset"; then
        rm -rf "$tmp"
        die "official release does not provide '$asset' for $OS_KERNEL/$OS_ARCH (download failed from $base)."
    fi
    expected="$(grep -E "^[0-9a-f]{64}  $asset\$" "$tmp/SHA256SUMS" | awk '{print $1}')"
    [ -n "$expected" ] || { rm -rf "$tmp"; die "SHA256SUMS has no entry for $asset — refusing to install an unverified binary"; }
    log "verifying SHA-256 against the official manifest"
    verify_sha256 "$tmp/$asset" "$expected"
    tar -xzf "$tmp/$asset" -C "$tmp" || { rm -rf "$tmp"; die "failed to extract $asset (corrupt or unexpected archive)"; }
    [ -x "$tmp/liora" ] || { rm -rf "$tmp"; die "archive $asset did not contain an executable 'liora' binary"; }
    $SUDO install -m 0755 "$tmp/liora" "$LIORA_DIR/bin/liora"
    rm -rf "$tmp"
    log "installed verified prebuilt binary ($asset, sha256 $expected)"
    return 0
}

install_binary() {
    if [ "${LIORA_FAKE_BIN:-0}" = 1 ]; then
        # TEST HOOK ONLY (clean-environment installer tests): installs a stub
        # binary so installer logic can be tested without a full Rust build.
        warn "LIORA_FAKE_BIN=1: installing stub binary (test mode)"
        printf '#!/usr/bin/env bash\necho "liora stub (dry-run ok)"\n' > "$LIORA_DIR/bin/liora"
        chmod 0755 "$LIORA_DIR/bin/liora"
        return 0
    fi
    if [ "$LIORA_MODE" = "prod" ]; then
        if ! install_release_binary; then
            install_prebuilt || die "production install failed: no verified prebuilt release available for this platform"
        else
            log "installed verified release binary (direct URL)"
        fi
    else
        build_from_source
    fi
    [ -x "$LIORA_DIR/bin/liora" ] || die "binary missing after install"
}

init_databases() {
    # Databases are created by the runtime on first start (whatsapp.db via
    # SqliteStore, liora.db via diesel migrations). Here we only ensure the
    # data dir exists with restrictive permissions; we never delete or
    # overwrite existing databases.
    mkdir -p "$LIORA_DIR/data"
    chmod 0700 "$LIORA_DIR/data"
    if is_root && id "$LIORA_USER" >/dev/null 2>&1 && [ "$LIORA_BACKEND" != "native" ]; then
        chown "$LIORA_USER:$LIORA_USER" "$LIORA_DIR/data"
    fi
    log "data directory ready: $LIORA_DIR/data (whatsapp.db + liora.db are created on first start)"
}

render_systemd_unit() {
    local template unit
    local candidate
    for candidate in \
        "$(dirname "${BASH_SOURCE[0]}")/apps/bot/deploy/liora.service.in" \
        "$LIORA_DIR/src/apps/bot/deploy/liora.service.in"; do
        [ -f "$candidate" ] && { template="$candidate"; break; }
    done
    if [ -z "${template:-}" ]; then
        # embedded fallback so a piped `curl | bash` install always works
        warn "no liora.service.in found on disk — using embedded unit template"
        cat <<'EOFUNIT'
[Unit]
Description=Liora WhatsApp bot (Rust runtime)
Documentation=https://github.com/naruyaizumi/liora
Wants=network-online.target
After=network-online.target
AssertPathExists=@WORK_DIR@
AssertFileNotEmpty=@WORK_DIR@/.env
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
Type=exec
User=@SERVICE_USER@
Group=@SERVICE_GROUP@
WorkingDirectory=@WORK_DIR@
ExecStart=@BIN_PATH@
ExecReload=/bin/kill -HUP $MAINPID
Restart=always
RestartSec=5
KillMode=mixed
KillSignal=SIGTERM
TimeoutStopSec=30
TimeoutStartSec=30
SuccessExitStatus=0 143
EnvironmentFile=@WORK_DIR@/.env
Environment="PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
Environment=MALLOC_ARENA_MAX=2
StandardOutput=journal
StandardError=journal
SyslogIdentifier=liora
TasksMax=4096
LimitNOFILE=262144

[Install]
WantedBy=multi-user.target
EOFUNIT
        return 0
    fi
    local user group
    if is_root && id "$LIORA_USER" >/dev/null 2>&1; then user="$LIORA_USER"; group="$LIORA_USER"; else user="$(id -un)"; group="$(id -gn)"; fi
    sed -e "s|@WORK_DIR@|$LIORA_DIR|g" \
        -e "s|@BIN_PATH@|$LIORA_DIR/bin/liora|g" \
        -e "s|@SERVICE_USER@|$user|g" \
        -e "s|@SERVICE_GROUP@|$group|g" \
        "$template"
}

render_launchd_plist() {
    local template candidate
    for candidate in \
        "$(dirname "${BASH_SOURCE[0]}")/apps/bot/deploy/com.liora.bot.plist.in" \
        "$LIORA_DIR/src/apps/bot/deploy/com.liora.bot.plist.in"; do
        [ -f "$candidate" ] && { template="$candidate"; break; }
    done
    if [ -z "${template:-}" ]; then
        warn "no com.liora.bot.plist.in found on disk — using embedded launchd template"
        cat <<'EOFPLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key><string>com.liora.bot</string>
    <key>ProgramArguments</key><array><string>@BIN_PATH@</string></array>
    <key>WorkingDirectory</key><string>@WORK_DIR@</string>
    <key>RunAtLoad</key><false/>
    <key>KeepAlive</key><true/>
    <key>StandardOutPath</key><string>@WORK_DIR@/liora.log</string>
    <key>StandardErrorPath</key><string>@WORK_DIR@/liora.err.log</string>
</dict>
</plist>
EOFPLIST
        return 0
    fi
    sed -e "s|@WORK_DIR@|$LIORA_DIR|g" -e "s|@BIN_PATH@|$LIORA_DIR/bin/liora|g" "$template"
}

install_service() {
    if [ "$OS_KERNEL" = "Darwin" ]; then
        case "$LIORA_BACKEND" in
            native) log "backend=native: no service manager; start manually with scripts/liora-ctl.sh start"; return 0 ;;
            launchd|auto|systemd)
                if [ "$LIORA_BACKEND" = "systemd" ]; then
                    die "systemd is not available on macOS — use --backend launchd or native"
                fi
                LIORA_BACKEND="launchd"
                ;;
        esac
        local plist_dir="$HOME/Library/LaunchAgents"
        mkdir -p "$plist_dir"
        log "installing launchd agent: $plist_dir/com.liora.bot.plist"
        render_launchd_plist > "$plist_dir/com.liora.bot.plist"
        chmod 0644 "$plist_dir/com.liora.bot.plist"
        export SERVICE_UNIT="$plist_dir/com.liora.bot.plist"
        return 0
    fi
    case "$LIORA_BACKEND" in
        native) log "backend=native: no service manager; use scripts/liora-ctl.sh (PID-file mode)"; return 0 ;;
        systemd) ;;
        auto)
            if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then LIORA_BACKEND="systemd"
            else LIORA_BACKEND="native"; warn "systemd not detected — using native (PID-file) backend"; fi
            ;;
        *) die "unknown backend '$LIORA_BACKEND'" ;;
    esac
    [ "$LIORA_BACKEND" = "native" ] && { log "backend=native: skipping systemd unit"; return 0; }
    is_root || die "systemd backend requires root"
    local unit_file="/etc/systemd/system/${LIORA_SERVICE_NAME}.service"
    log "installing $unit_file"
    render_systemd_unit | $SUDO tee "$unit_file" >/dev/null
    $SUDO chmod 0644 "$unit_file"
    $SUDO systemctl daemon-reload
    $SUDO systemctl enable "$LIORA_SERVICE_NAME" || warn "could not enable service (systemd may be offline)"
    export SERVICE_UNIT="$unit_file"
}

verify_install() {
    log "verifying installation (offline dry-run: no WhatsApp connection is made)"
    local out
    if ! out="$(LIORA_DRY_RUN=1 LIORA_DATABASE_DIR="$LIORA_DIR/data" "$LIORA_DIR/bin/liora" 2>&1)"; then
        die "dry-run verification failed:\n$out"
    fi
    printf '%s\n' "$out" | grep -q "dry" || warn "dry-run log did not contain expected marker"
    log "dry-run OK: config, stores, and transport constructed without connecting"
}

maybe_start() {
    case "$LIORA_BACKEND" in
        systemd)
            if [ "$LIORA_START" = 1 ] || confirm "Enable and start $LIORA_SERVICE_NAME now?"; then
                $SUDO systemctl start "$LIORA_SERVICE_NAME"
                $SUDO systemctl --no-pager --full status "$LIORA_SERVICE_NAME" || true
            else
                log "service installed but not started — start it with: sudo systemctl start $LIORA_SERVICE_NAME"
            fi
            ;;
        launchd)
            if [ "$LIORA_START" = 1 ] || confirm "Load the launchd agent com.liora.bot now?"; then
                launchctl unload "$HOME/Library/LaunchAgents/com.liora.bot.plist" 2>/dev/null || true
                launchctl load -w "$HOME/Library/LaunchAgents/com.liora.bot.plist"
            else
                log "agent installed but not loaded — load it with: launchctl load -w ~/Library/LaunchAgents/com.liora.bot.plist"
            fi
            ;;
        *) log "native backend: start manually with scripts/liora-ctl.sh start" ;;
    esac
}

main() {
    parse_args "$@"
    detect_os
    install_deps
    setup_dirs
    setup_env
    validate_env
    install_binary
    init_databases
    install_service
    verify_install
    maybe_start
    log "installation complete."
    log "  binary : $LIORA_DIR/bin/liora"
    log "  config : $LIORA_DIR/.env (edit before first real run)"
    log "  data   : $LIORA_DIR/data (whatsapp.db, liora.db)"
    log "  manage : apps/bot/scripts/liora-ctl.sh {start|stop|restart|status|logs|update|doctor|backup|uninstall}"
}

main "$@"
