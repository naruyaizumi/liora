#!/usr/bin/env bash

LIORA_CORE_LOADED=1

REPO_URL="${LIORA_REPO:-https://github.com/naruyaizumi/liora.git}"
SERVICE_NAME="${LIORA_SERVICE_NAME:-liora}"
CLI_NAME="${LIORA_CLI_NAME:-bot}"
WORK_DIR=""
BACKUP_DIR=""
STATE_DIR="${STATE_DIR:-}"
STATE_FILE=""
USER_HOME=""
BIN_DIR=""
HELPER_FILE=""
CLI_PATH=""
BASH_BIN=""
SERVICE_BACKEND=""
NODE_BIN=""
NODE_PREV=""
NODE_BIN_DIR=""
NODE_VERSION=""
NODE_MAJOR=0
NODE_FLAGS=""
ENTRY=""
HEAP_MB=""
MEM_HIGH_MB=""
MEM_MAX_MB=""
CPU_CORES=1
TZ_VALUE="${LIORA_TZ:-}"
PM_NAME=""
PM_BIN=""
PM_VERSION=""
PM_FROZEN=0
PM_BERRY=0
PM_FORCE="${LIORA_PM:-}"
ASSUME_YES="${LIORA_YES:-0}"
HAVE_TTY=0
ARCH="unknown"
OS_KIND="unknown"
OS_ID="unknown"
OS_VERSION="unknown"
OS_LIKE=""
IS_TERMUX=0
IS_WSL=0
IS_ISH=0
IS_CONTAINER=0
IS_ROOT=0
SUDO_CMD=""
PRIV_OK=1
PKG_MANAGER="none"
PKG_REFRESHED=0

init_ui() {
    if [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-}" != "dumb" ]; then
        RED=$'\033[0;31m'
        GREEN=$'\033[0;32m'
        YELLOW=$'\033[0;33m'
        BLUE=$'\033[0;34m'
        MAGENTA=$'\033[0;35m'
        CYAN=$'\033[0;36m'
        WHITE=$'\033[0;37m'
        GRAY=$'\033[0;90m'
        BOLD=$'\033[1m'
        DIM=$'\033[2m'
        RESET=$'\033[0m'
    else
        RED="" GREEN="" YELLOW="" BLUE="" MAGENTA="" CYAN="" WHITE="" GRAY="" BOLD="" DIM="" RESET=""
    fi

    local loc="${LC_ALL:-${LC_CTYPE:-${LANG:-}}}" utf=0
    case "$loc" in
        *[Uu][Tt][Ff]-8* | *[Uu][Tt][Ff]8*) utf=1 ;;
    esac
    if [ "${LIORA_ASCII:-}" = 1 ]; then utf=0; fi
    if [ "${LIORA_ASCII:-}" = 0 ]; then utf=1; fi

    if [ "$utf" = 1 ]; then
        ICON_OK="✓" ICON_ERR="✗" ICON_INFO="ℹ" ICON_WARN="⚠" STAR="✦" ARROW="→" RULE_CHAR="─"
    else
        ICON_OK="+" ICON_ERR="x" ICON_INFO="i" ICON_WARN="!" STAR="*" ARROW="->" RULE_CHAR="-"
    fi

    RULE=""
    local i=0
    while [ "$i" -lt 60 ]; do
        RULE="${RULE}${RULE_CHAR}"
        i=$((i + 1))
    done
}

ts() { date "+${LIORA_TS_FORMAT:-%H:%M:%S}"; }
log() { printf '%s[%s]%s %s%s%s %s\n' "$GRAY" "$(ts)" "$RESET" "$GREEN" "$ICON_OK" "$RESET" "$*"; }
info() { printf '%s[%s]%s %s%s%s %s\n' "$GRAY" "$(ts)" "$RESET" "$BLUE" "$ICON_INFO" "$RESET" "$*"; }
warn() { printf '%s[%s]%s %s%s%s %s\n' "$GRAY" "$(ts)" "$RESET" "$YELLOW" "$ICON_WARN" "$RESET" "$*"; }
error() { printf '%s[%s]%s %s%s%s %s\n' "$GRAY" "$(ts)" "$RESET" "$RED" "$ICON_ERR" "$RESET" "$*" >&2; }
die() {
    error "$*"
    exit 1
}
say() { printf '%s\n' "$*"; }
rule() { printf '%s%s%s\n' "$GRAY" "$RULE" "$RESET"; }

header() {
    say ""
    say "${BOLD}${CYAN} ${STAR} $1 ${STAR} ${RESET}"
    rule
    if [ -n "${2:-}" ]; then say "${DIM}$2${RESET}"; fi
    say ""
}

clear_screen() {
    if [ -t 1 ] && [ -z "${LIORA_NO_CLEAR:-}" ] && command -v clear >/dev/null 2>&1; then
        clear || true
    fi
}

has_cmd() { command -v "$1" >/dev/null 2>&1; }

detect_tty() {
    HAVE_TTY=0
    if { : </dev/tty; } 2>/dev/null; then HAVE_TTY=1; fi
    if [ "${LIORA_NONINTERACTIVE:-0}" = 1 ]; then HAVE_TTY=0; fi
}

can_prompt() {
    if [ "$HAVE_TTY" = 1 ] && [ "$ASSUME_YES" != 1 ]; then return 0; fi
    return 1
}

tty_read() {
    local __prompt="$2"
    printf '%s' "$__prompt" >&2
    IFS= read -r "$1" </dev/tty || printf -v "$1" '%s' ""
}

ask_value() {
    local __var="$1" __label="$2" __def="${3-}" __check="${4-}" __env="${5-}" __err="${6:-Invalid value.}"
    local __ans="" __shown="" __prompting=0

    if [ -n "$__env" ] && [ -n "${!__env:-}" ]; then
        __ans="${!__env}"
        if [ -n "$__check" ] && ! "$__check" "$__ans"; then die "$__err ($__env)"; fi
        printf -v "$__var" '%s' "$__ans"
        return 0
    fi

    if [ "$HAVE_TTY" = 1 ] && { [ "$ASSUME_YES" != 1 ] || [ -z "$__def" ]; }; then __prompting=1; fi

    while :; do
        if [ "$__prompting" = 1 ]; then
            __shown=""
            if [ -n "$__def" ]; then __shown=" ${DIM}[default: ${__def}]${RESET}"; fi
            tty_read __ans "${WHITE}${__label}${RESET}${__shown}: "
            if [ -z "$__ans" ]; then __ans="$__def"; fi
        else
            __ans="$__def"
            if [ -z "$__ans" ]; then die "Missing value for '${__label}'. Set ${__env:-the matching environment variable}."; fi
        fi

        if [ -z "$__check" ] || "$__check" "$__ans"; then
            printf -v "$__var" '%s' "$__ans"
            return 0
        fi

        error "$__err"
        if [ "$__prompting" != 1 ]; then exit 1; fi
    done
}

ask_yes_no() {
    local __var="$1" __label="$2" __def="${3:-N}" __env="${4-}" __ans="" __hint="y/N"
    case "$__def" in [Yy]*) __hint="Y/n" ;; esac

    if [ -n "$__env" ] && [ -n "${!__env:-}" ]; then
        case "${!__env}" in
            1 | [Tt]rue | [Yy]*) printf -v "$__var" '%s' 1 ;;
            *) printf -v "$__var" '%s' 0 ;;
        esac
        return 0
    fi

    if can_prompt; then
        while :; do
            tty_read __ans "${WHITE}${__label}${RESET} ${DIM}[${__hint}]${RESET}: "
            __ans="${__ans:-$__def}"
            case "$__ans" in
                [Yy]*) printf -v "$__var" '%s' 1; return 0 ;;
                [Nn]*) printf -v "$__var" '%s' 0; return 0 ;;
            esac
            error "Enter Y or N."
        done
    fi

    case "$__def" in
        [Yy]*) printf -v "$__var" '%s' 1 ;;
        *) printf -v "$__var" '%s' 0 ;;
    esac
}

confirm() {
    local __r=0
    ask_yes_no __r "$@"
    [ "$__r" = 1 ]
}

ask_choice() {
    local __var="$1" __label="$2" __def="$3" __env="$4"
    shift 4
    local -a __o=("$@")
    local __n="${#__o[@]}" __ans="" __i __cand

    if [ -n "$__env" ] && [ -n "${!__env:-}" ]; then
        __cand="${!__env}"
        for __i in "${!__o[@]}"; do
            if [ "${__o[$__i]}" = "$__cand" ]; then
                printf -v "$__var" '%s' "$__cand"
                return 0
            fi
        done
        die "Invalid value in $__env: $__cand"
    fi

    if can_prompt; then
        for __i in "${!__o[@]}"; do
            printf '  %s%s)%s %s\n' "$DIM" "$((__i + 1))" "$RESET" "${__o[$__i]}" >&2
        done
        while :; do
            tty_read __ans "${WHITE}${__label}${RESET} ${DIM}[default: ${__def}]${RESET}: "
            __ans="${__ans:-$__def}"
            if [[ "$__ans" =~ ^[0-9]+$ ]] && ((__ans >= 1 && __ans <= __n)); then
                printf -v "$__var" '%s' "${__o[$((__ans - 1))]}"
                return 0
            fi
            error "Enter a number between 1 and ${__n}."
        done
    fi

    printf -v "$__var" '%s' "${__o[$((__def - 1))]}"
}

detect_platform() {
    local uname_s
    uname_s="$(uname -s 2>/dev/null || echo unknown)"
    ARCH="$(uname -m 2>/dev/null || echo unknown)"
    OS_KIND="unknown"
    OS_ID="unknown"
    OS_VERSION="unknown"
    OS_LIKE=""
    IS_TERMUX=0
    IS_WSL=0
    IS_ISH=0
    IS_CONTAINER=0

    case "$uname_s" in
        Linux)
            OS_KIND="linux"
            if [ -n "${TERMUX_VERSION:-}" ] || [[ "${PREFIX:-}" == *com.termux* ]]; then IS_TERMUX=1; fi
            if [ -n "${WSL_DISTRO_NAME:-}" ] || grep -qi microsoft /proc/version 2>/dev/null; then IS_WSL=1; fi
            if [ -e /proc/ish ]; then IS_ISH=1; fi
            if [ -f /.dockerenv ] || grep -qaE 'docker|kubepods|containerd|lxc' /proc/1/cgroup 2>/dev/null; then IS_CONTAINER=1; fi
            if [ -r /etc/os-release ]; then
                OS_ID="$(. /etc/os-release >/dev/null 2>&1 && printf '%s' "${ID:-unknown}")"
                OS_VERSION="$(. /etc/os-release >/dev/null 2>&1 && printf '%s' "${VERSION_ID:-unknown}")"
                OS_LIKE="$(. /etc/os-release >/dev/null 2>&1 && printf '%s' "${ID_LIKE:-}")"
            fi
            if [ "$IS_TERMUX" = 1 ]; then
                OS_ID="termux"
                OS_VERSION="android $(getprop ro.build.version.release 2>/dev/null || echo unknown)"
            fi
            ;;
        Darwin)
            OS_KIND="macos"
            OS_ID="macos"
            OS_VERSION="$(sw_vers -productVersion 2>/dev/null || uname -r)"
            ;;
        MINGW* | MSYS* | CYGWIN*)
            OS_KIND="windows"
            OS_ID="windows"
            OS_VERSION="$(uname -r 2>/dev/null || echo unknown)"
            ;;
        FreeBSD | OpenBSD | NetBSD | DragonFly)
            OS_KIND="bsd"
            OS_ID="$(printf '%s' "$uname_s" | tr '[:upper:]' '[:lower:]')"
            OS_VERSION="$(uname -r 2>/dev/null || echo unknown)"
            ;;
    esac

    OS_ID="${OS_ID:-unknown}"
    BASH_BIN="$(command -v bash 2>/dev/null || echo /bin/bash)"
}

platform_label() {
    local label="${OS_ID} ${OS_VERSION}"
    if [ "$IS_WSL" = 1 ]; then label="${label} (WSL)"; fi
    if [ "$IS_ISH" = 1 ]; then label="${label} (iSH)"; fi
    if [ "$IS_CONTAINER" = 1 ]; then label="${label} (container)"; fi
    printf '%s %s' "$label" "$ARCH"
}

detect_privilege() {
    IS_ROOT=0
    if [ "$(id -u 2>/dev/null || echo 1)" = 0 ]; then IS_ROOT=1; fi
    SUDO_CMD=""
    PRIV_OK=1
    if [ "$IS_ROOT" = 1 ] || [ "$IS_TERMUX" = 1 ] || [ "$OS_KIND" = windows ]; then
        return 0
    fi
    if has_cmd sudo; then
        SUDO_CMD="sudo"
    elif has_cmd doas; then
        SUDO_CMD="doas"
    else
        PRIV_OK=0
    fi
}

run_priv() {
    if [ -n "$SUDO_CMD" ]; then
        "$SUDO_CMD" "$@"
    elif [ "$IS_ROOT" = 1 ] || [ "$PRIV_OK" = 1 ]; then
        "$@"
    else
        error "Administrator privileges are required (root, sudo or doas)."
        return 1
    fi
}

detect_pkg_manager() {
    PKG_MANAGER="none"
    if [ "$IS_TERMUX" = 1 ] && has_cmd pkg; then
        PKG_MANAGER="termux"
    elif has_cmd apt-get; then
        PKG_MANAGER="apt"
    elif has_cmd dnf; then
        PKG_MANAGER="dnf"
    elif has_cmd yum; then
        PKG_MANAGER="yum"
    elif has_cmd apk; then
        PKG_MANAGER="apk"
    elif has_cmd pacman; then
        PKG_MANAGER="pacman"
    elif has_cmd zypper; then
        PKG_MANAGER="zypper"
    elif has_cmd xbps-install; then
        PKG_MANAGER="xbps"
    elif has_cmd brew; then
        PKG_MANAGER="brew"
    elif [ "$OS_KIND" = bsd ] && has_cmd pkg; then
        PKG_MANAGER="freebsd"
    fi
}

pkg_names() {
    case "$1" in
        node)
            case "$PKG_MANAGER" in
                termux | xbps) printf '%s' "nodejs" ;;
                brew) printf '%s' "node" ;;
                freebsd) printf '%s' "node npm" ;;
                *) printf '%s' "nodejs npm" ;;
            esac
            ;;
        *) printf '%s' "$1" ;;
    esac
}

pkg_refresh() {
    if [ "$PKG_REFRESHED" = 1 ]; then return 0; fi
    PKG_REFRESHED=1
    case "$PKG_MANAGER" in
        apt) run_priv apt-get update -qq ;;
        pacman) run_priv pacman -Sy --noconfirm ;;
        zypper) run_priv zypper --non-interactive refresh ;;
        xbps) run_priv xbps-install -S ;;
        termux) pkg update -y >/dev/null 2>&1 || true ;;
        *) return 0 ;;
    esac
}

pkg_install() {
    local -a pk=()
    local l n
    for l in "$@"; do
        for n in $(pkg_names "$l"); do pk+=("$n"); done
    done
    if [ "${#pk[@]}" -eq 0 ]; then return 0; fi
    case "$PKG_MANAGER" in
        apt) run_priv env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${pk[@]}" ;;
        dnf) run_priv dnf install -y -q "${pk[@]}" ;;
        yum) run_priv yum install -y -q "${pk[@]}" ;;
        apk) run_priv apk add --no-cache "${pk[@]}" ;;
        pacman) run_priv pacman -S --needed --noconfirm "${pk[@]}" ;;
        zypper) run_priv zypper --non-interactive install "${pk[@]}" ;;
        xbps) run_priv xbps-install -y "${pk[@]}" ;;
        brew) brew install "${pk[@]}" ;;
        termux) pkg install -y "${pk[@]}" ;;
        freebsd) run_priv pkg install -y "${pk[@]}" ;;
        *) return 1 ;;
    esac
}

augment_path() {
    local d
    for d in "${USER_HOME:-${HOME:-}}/.local/bin" "${USER_HOME:-${HOME:-}}/.bun/bin" "${USER_HOME:-${HOME:-}}/.volta/bin" "${PNPM_HOME:-${HOME:-}/.local/share/pnpm}" /opt/homebrew/bin /usr/local/bin; do
        if [ -d "$d" ]; then
            case ":$PATH:" in
                *":$d:"*) ;;
                *) PATH="$PATH:$d" ;;
            esac
        fi
    done
    export PATH
}

sort_by_version_desc() {
    awk '{
        if (match($0, /[0-9]+\.[0-9]+\.[0-9]+/)) {
            v = substr($0, RSTART, RLENGTH)
            split(v, a, ".")
            printf "%09d%09d%09d\t%s\n", a[1], a[2], a[3], $0
        } else {
            printf "000000000000000000000000000\t%s\n", $0
        }
    }' | sort -r | cut -f2-
}

init_paths() {
    local base="${HOME:-}"
    if [ "$IS_ROOT" = 1 ] && [ "$OS_KIND" = linux ] && [ "$IS_TERMUX" != 1 ] && [ -d /root ] && [ -w /root ]; then
        base="/root"
    fi
    if [ -z "$base" ]; then base="$(cd ~ 2>/dev/null && pwd)"; fi
    USER_HOME="$base"

    WORK_DIR="${LIORA_DIR:-$base/liora}"
    case "$WORK_DIR" in
        /* | [A-Za-z]:*) ;;
        *) WORK_DIR="$PWD/$WORK_DIR" ;;
    esac
    BACKUP_DIR="${LIORA_BACKUP_DIR:-$base/${SERVICE_NAME}_backups}"
    STATE_DIR="${LIORA_STATE_DIR:-${XDG_CONFIG_HOME:-$base/.config}/$SERVICE_NAME}"
    STATE_FILE="$STATE_DIR/install.conf"
}

dir_usable() {
    local d="$1"
    if [ -d "$d" ] && [ -w "$d" ]; then return 0; fi
    if [ ! -e "$d" ] && [ "$IS_ROOT" = 1 ] && mkdir -p "$d" 2>/dev/null; then return 0; fi
    return 1
}

resolve_bin_dir() {
    if [ -n "${LIORA_BIN_DIR:-}" ]; then
        BIN_DIR="$LIORA_BIN_DIR"
    elif [ "$IS_TERMUX" = 1 ] && [ -n "${PREFIX:-}" ]; then
        BIN_DIR="$PREFIX/bin"
    elif dir_usable /usr/local/bin; then
        BIN_DIR="/usr/local/bin"
    else
        BIN_DIR="$USER_HOME/.local/bin"
    fi
    HELPER_FILE="$BIN_DIR/$CLI_NAME"
    CLI_PATH="$HELPER_FILE"
}

mem_total_mb() {
    local mb=""
    if [ -r /proc/meminfo ]; then
        mb="$(awk '/^MemTotal:/ {printf "%d", $2 / 1024; exit}' /proc/meminfo 2>/dev/null || true)"
    elif has_cmd sysctl; then
        mb="$(( $(sysctl -n hw.memsize 2>/dev/null || echo 0) / 1048576 ))"
    fi
    if ! [[ "$mb" =~ ^[0-9]+$ ]] || [ "$mb" -le 0 ]; then mb=1024; fi
    printf '%s' "$mb"
}

cpu_count() {
    local n=""
    n="$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"
    if ! [[ "$n" =~ ^[0-9]+$ ]] || [ "$n" -le 0 ]; then n=1; fi
    printf '%s' "$n"
}

calc_limits() {
    local mem
    mem="$(mem_total_mb)"
    CPU_CORES="$(cpu_count)"

    if [[ "${LIORA_HEAP_MB:-}" =~ ^[0-9]+$ ]]; then
        HEAP_MB="$LIORA_HEAP_MB"
    elif [ "$mem" -le 512 ]; then
        HEAP_MB=128
    elif [ "$mem" -le 1024 ]; then
        HEAP_MB=192
    elif [ "$mem" -le 2048 ]; then
        HEAP_MB=256
    elif [ "$mem" -le 4096 ]; then
        HEAP_MB=384
    else
        HEAP_MB=512
    fi

    MEM_HIGH_MB="${LIORA_MEM_HIGH_MB:-$((HEAP_MB * 8 / 5))}"
    MEM_MAX_MB="${LIORA_MEM_MAX_MB:-$((HEAP_MB * 9 / 5))}"
}

detect_timezone() {
    local tz="${LIORA_TZ:-}"
    if [ -z "$tz" ] && has_cmd timedatectl; then
        tz="$(timedatectl show -p Timezone --value 2>/dev/null || true)"
    fi
    if [ -z "$tz" ] && [ -r /etc/timezone ]; then
        tz="$(head -n 1 /etc/timezone 2>/dev/null || true)"
    fi
    if [ -z "$tz" ] && [ -L /etc/localtime ]; then
        tz="$(readlink /etc/localtime 2>/dev/null | sed 's|.*/zoneinfo/||' || true)"
    fi
    if [ -z "$tz" ] && has_cmd getprop; then
        tz="$(getprop persist.sys.timezone 2>/dev/null || true)"
    fi
    if [ -z "$tz" ] && [ -n "${TZ:-}" ]; then tz="${TZ#:}"; fi
    if ! [[ "$tz" =~ ^[A-Za-z0-9_+/-]+$ ]]; then tz="UTC"; fi
    printf '%s' "$tz"
}

node_candidates() {
    local home="${USER_HOME:-${HOME:-}}" p
    if [ -n "${LIORA_NODE:-}" ]; then printf '%s\n' "$LIORA_NODE"; fi
    if [ -n "$NODE_PREV" ]; then printf '%s\n' "$NODE_PREV"; fi
    command -v node 2>/dev/null || true

    local -a globs=(
        "${NVM_DIR:-$home/.nvm}/versions/node/*/bin/node"
        "${NVM_DIR:-$home/.nvm}/v*/bin/node"
        "${FNM_DIR:-$home/.local/share/fnm}/node-versions/*/installation/bin/node"
        "$home/.fnm/node-versions/*/installation/bin/node"
        "$home/Library/Application Support/fnm/node-versions/*/installation/bin/node"
        "${ASDF_DATA_DIR:-$home/.asdf}/installs/nodejs/*/bin/node"
        "${MISE_DATA_DIR:-$home/.local/share/mise}/installs/node/*/bin/node"
        "$home/.nodenv/versions/*/bin/node"
        "${N_PREFIX:-/usr/local}/n/versions/node/*/bin/node"
    )
    for p in "${globs[@]}"; do
        compgen -G "$p" 2>/dev/null | sort_by_version_desc || true
    done

    local -a fixed=(
        "$home/.volta/bin/node"
        "${VOLTA_HOME:-/nonexistent}/bin/node"
        "${PREFIX:-/nonexistent}/bin/node"
        "/opt/homebrew/bin/node"
        "/usr/local/bin/node"
        "/home/linuxbrew/.linuxbrew/bin/node"
        "/usr/bin/node"
        "/usr/bin/nodejs"
        "/c/Program Files/nodejs/node.exe"
    )
    for p in "${fixed[@]}"; do printf '%s\n' "$p"; done
}

select_node() {
    NODE_PREV="${NODE_BIN:-}"
    NODE_BIN=""
    local c real
    while IFS= read -r c; do
        if [ -z "$c" ] || [ ! -x "$c" ]; then continue; fi
        if "$c" -e 0 >/dev/null 2>&1; then
            NODE_BIN="$c"
            break
        fi
    done < <(node_candidates)

    if [ -z "$NODE_BIN" ]; then return 1; fi

    case "$NODE_BIN" in
        */shims/* | */.volta/bin/* | */mise/shims/*)
            real="$("$NODE_BIN" -p 'process.execPath' 2>/dev/null || true)"
            if [ -n "$real" ] && has_cmd cygpath && [[ "$real" =~ ^[A-Za-z]: ]]; then real="$(cygpath -u "$real")"; fi
            if [ -n "$real" ] && [ -x "$real" ]; then NODE_BIN="$real"; fi
            ;;
    esac

    NODE_VERSION="$("$NODE_BIN" --version 2>/dev/null || echo unknown)"
    NODE_MAJOR="${NODE_VERSION#v}"
    NODE_MAJOR="${NODE_MAJOR%%.*}"
    if ! [[ "$NODE_MAJOR" =~ ^[0-9]+$ ]]; then NODE_MAJOR=0; fi
    NODE_BIN_DIR="${NODE_BIN%/*}"
    PATH="$NODE_BIN_DIR:$PATH"
    export PATH
}

node_supports() { "$NODE_BIN" "$@" -e 0 >/dev/null 2>&1; }

prepare_runtime() {
    calc_limits
    local f flags=""
    for f in --expose-gc --heapsnapshot-signal=SIGUSR2 --enable-source-maps; do
        if node_supports "$f"; then flags="${flags:+$flags }$f"; fi
    done
    NODE_FLAGS="$flags"
    if [ -z "$TZ_VALUE" ]; then TZ_VALUE="$(detect_timezone)"; fi
}

detect_entry() {
    local d="${1:-$WORK_DIR}" e="${LIORA_ENTRY:-}" main=""
    if [ -z "$e" ] && [ -f "$d/apps/bot/src/main.ts" ]; then e="apps/bot/src/main.ts"; fi
    if [ -z "$e" ] && [ -f "$d/apps/bot/package.json" ] && [ -n "$NODE_BIN" ]; then
        main="$(cd "$d/apps/bot" && "$NODE_BIN" -e 'try{process.stdout.write(require("./package.json").main||"")}catch(e){}' 2>/dev/null || true)"
        if [ -n "$main" ]; then e="apps/bot/$main"; fi
    fi
    if [ -z "$e" ] && [ -f "$d/apps/bot/index.js" ]; then e="apps/bot/index.js"; fi
    if [ -z "$e" ]; then return 1; fi
    ENTRY="$e"
}

check_engines() {
    local d="${1:-$WORK_DIR}" req
    req="$(cd "$d/apps/bot" && "$NODE_BIN" -e 'try{const e=require("./package.json").engines;process.stdout.write((e&&e.node)||"")}catch(e){}' 2>/dev/null || true)"
    if [ -z "$req" ]; then return 0; fi
    if "$NODE_BIN" -e '
        const m = (process.argv[1] || "").match(/(?:>=|\^|~|>)\s*v?(\d+)/);
        if (!m) process.exit(0);
        process.exit(parseInt(process.versions.node, 10) >= parseInt(m[1], 10) ? 0 : 1);
    ' "$req"; then
        return 0
    fi
    warn "package.json asks for Node.js '${req}' but this system runs ${NODE_VERSION}."
    if [ "${LIORA_STRICT_ENGINES:-0}" = 1 ]; then return 1; fi
    warn "Continuing anyway. Set LIORA_STRICT_ENGINES=1 to make this fatal."
    return 0
}

pm_from_field() {
    local f="$1/package.json" v=""
    if [ -f "$f" ]; then
        v="$(grep -o '"packageManager"[[:space:]]*:[[:space:]]*"[a-z]*' "$f" 2>/dev/null | head -n 1 | sed 's/.*"//' || true)"
    fi
    printf '%s' "$v"
}

pm_has_lock() {
    local d="$2"
    case "$1" in
        yarn) [ -f "$d/yarn.lock" ] ;;
        pnpm) [ -f "$d/pnpm-lock.yaml" ] ;;
        bun) [ -f "$d/bun.lock" ] || [ -f "$d/bun.lockb" ] ;;
        npm) [ -f "$d/package-lock.json" ] || [ -f "$d/npm-shrinkwrap.json" ] ;;
        *) return 1 ;;
    esac
}

pm_ok() {
    has_cmd "$1" && "$1" --version >/dev/null 2>&1
}

ensure_pm() {
    local pm="$1"
    if pm_ok "$pm"; then return 0; fi
    if [ "$pm" = npm ]; then
        info "npm is missing; trying to install it..."
        pkg_refresh || true
        pkg_install npm >/dev/null 2>&1 || true
        hash -r
        pm_ok npm
        return
    fi

    export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
    if [ "$pm" != bun ] && has_cmd corepack; then
        info "Trying to activate ${pm} through corepack..."
        corepack enable >/dev/null 2>&1 || true
        if [ "$pm" = yarn ] || [ "$pm" = pnpm ]; then
            corepack prepare "${pm}@latest" --activate >/dev/null 2>&1 || true
        fi
        hash -r
        if pm_ok "$pm"; then return 0; fi
    fi

    if has_cmd npm; then
        info "Installing ${pm} with npm..."
        if npm install -g --fetch-retries=1 --fetch-timeout=30000 "$pm" >/dev/null 2>&1; then
            hash -r
            if pm_ok "$pm"; then return 0; fi
        fi
        if npm install -g --fetch-retries=1 --fetch-timeout=30000 --prefix "$USER_HOME/.local" "$pm" >/dev/null 2>&1; then
            PATH="$USER_HOME/.local/bin:$PATH"
            export PATH
            hash -r
            if pm_ok "$pm"; then return 0; fi
        fi
    fi
    return 1
}

resolve_pm() {
    local dir="${1:-$WORK_DIR}" want="" src="" p
    PM_NAME="" PM_BIN="" PM_VERSION="" PM_FROZEN=0 PM_BERRY=0

    if [ -n "$PM_FORCE" ]; then
        want="$PM_FORCE"
        src="override"
    else
        want="$(pm_from_field "$dir")"
        if [ -n "$want" ]; then src="packageManager field"; fi
        if [ -z "$want" ]; then
            for p in pnpm yarn bun npm; do
                if pm_has_lock "$p" "$dir"; then
                    want="$p"
                    src="lockfile"
                    break
                fi
            done
        fi
    fi

    case "$want" in
        npm | yarn | pnpm | bun) ;;
        "") ;;
        *)
            warn "Unsupported package manager '${want}'; falling back to auto-detection."
            want=""
            ;;
    esac

    if [ -z "$want" ]; then
        for p in npm pnpm yarn bun; do
            if pm_ok "$p"; then
                want="$p"
                src="installed"
                break
            fi
        done
    fi

    if [ -z "$want" ]; then
        error "No package manager found (npm, pnpm, yarn or bun)."
        return 1
    fi

    if ! pm_ok "$want"; then
        if ! ensure_pm "$want"; then
            warn "Could not provide ${want}; falling back to npm."
            if ! ensure_pm npm; then
                error "No usable package manager is available."
                return 1
            fi
            want="npm"
            src="fallback"
        fi
    fi

    PM_NAME="$want"
    PM_BIN="$(command -v "$want")"
    PM_VERSION="$("$PM_BIN" --version 2>/dev/null | head -n 1 || true)"

    if pm_has_lock "$PM_NAME" "$dir" && [ "${LIORA_FROZEN:-1}" != 0 ]; then PM_FROZEN=1; fi
    if [ "$PM_NAME" = yarn ] && [ -f "$dir/yarn.lock" ] && grep -q '^__metadata:' "$dir/yarn.lock" 2>/dev/null; then PM_BERRY=1; fi
    if [ "$PM_NAME" = yarn ] && [ -f "$dir/.yarnrc.yml" ]; then PM_BERRY=1; fi

    info "Package manager: ${CYAN}${PM_NAME}${RESET} ${DIM}${PM_VERSION} (${src})${RESET}"
}

pm_install_deps() {
    local dir="${1:-$WORK_DIR}"
    if [ ! -f "$dir/package.json" ]; then
        error "package.json not found in ${dir}."
        return 1
    fi

    resolve_pm "$dir" || return 1

    local -a cmd=("$PM_BIN" install)
    case "$PM_NAME" in
        npm)
            if [ "$PM_FROZEN" = 1 ]; then cmd=("$PM_BIN" ci); fi
            cmd+=(--no-audit --no-fund)
            if [ "$PM_FROZEN" = 0 ]; then cmd+=(--no-package-lock); fi
            ;;
        yarn)
            if [ "$PM_BERRY" = 1 ]; then
                if [ "$PM_FROZEN" = 1 ]; then cmd+=(--immutable); fi
            else
                if [ "$PM_FROZEN" = 1 ]; then cmd+=(--frozen-lockfile); fi
                cmd+=(--non-interactive)
            fi
            ;;
        pnpm | bun)
            if [ "$PM_FROZEN" = 1 ]; then cmd+=(--frozen-lockfile); fi
            ;;
    esac

    if [ "$PM_FROZEN" = 1 ]; then
        info "Installing dependencies from the lockfile..."
    else
        warn "No matching lockfile for ${PM_NAME}; installing without a frozen lockfile."
    fi

    if ! (cd "$dir" && CI=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 "${cmd[@]}"); then
        error "Dependency installation failed."
        warn "If the lockfile is out of date, retry with LIORA_FROZEN=0."
        warn "Native modules may need build tools (python3, make, g++/clang)."
        return 1
    fi
}

get_versions() {
    git ls-remote --tags --refs "$REPO_URL" 2>/dev/null |
        awk -F/ '{ t = $NF; if (t ~ /^v?[0-9]+\.[0-9]+\.[0-9]+$/) { k = t; sub(/^v/, "", k); print k "\t" t } }' |
        sort -t. -k1,1nr -k2,2nr -k3,3nr |
        cut -f2
}

get_latest() {
    get_versions | sed -n '1p'
}

validate_sha() {
    [[ "$1" =~ ^[a-fA-F0-9]{7,40}$ ]]
}

env_get() {
    local f="$1" k="$2" v=""
    if [ -f "$f" ]; then
        v="$(grep -m1 "^${k}=" "$f" 2>/dev/null | cut -d= -f2- || true)"
    fi
    v="${v%$'\r'}"
    v="${v#\"}"
    v="${v%\"}"
    v="${v#\'}"
    v="${v%\'}"
    printf '%s' "$v" | tr -d ' '
}

quote_env_value() {
    local v="$1"
    if [[ "$v" != *"'"* ]]; then
        printf "'%s'" "$v"
        return 0
    fi
    v="${v//\\/\\\\}"
    v="${v//\"/\\\"}"
    printf '"%s"' "$v"
}

mk_tmp() {
    mktemp "${TMPDIR:-/tmp}/liora.XXXXXX" 2>/dev/null || mktemp "${STATE_DIR:-.}/tmp.XXXXXX"
}

write_state() {
    mkdir -p "$STATE_DIR"
    local tmp="$STATE_DIR/install.conf.tmp" k
    : >"$tmp"
    for k in SERVICE_NAME CLI_NAME WORK_DIR BACKUP_DIR REPO_URL STATE_DIR SERVICE_BACKEND NODE_BIN NODE_FLAGS ENTRY HEAP_MB TZ_VALUE PM_FORCE CLI_PATH BASH_BIN; do
        printf '%s=%q\n' "$k" "${!k:-}" >>"$tmp"
    done
    chmod 600 "$tmp" 2>/dev/null || true
    mv -f "$tmp" "$STATE_FILE"
}

load_state() {
    if [ ! -f "$STATE_FILE" ]; then return 1; fi
    # shellcheck disable=SC1090
    . "$STATE_FILE"
    if [ -n "${LIORA_PM:-}" ]; then PM_FORCE="$LIORA_PM"; fi
    return 0
}
