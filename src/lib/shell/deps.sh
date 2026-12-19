
#!/bin/bash
# System Dependencies Management

detect_distro() {
    if [[ ! -f /etc/os-release ]]; then
        error "Cannot detect operating system."
        exit 1
    fi

    . /etc/os-release

    export OS_ID="${ID:-unknown}"
    export OS_VERSION="${VERSION_ID:-unknown}"

    case "$OS_ID" in
        ubuntu|debian)
            PKG_MANAGER="apt-get"
            PKG_UPDATE=(apt-get update -qq)
            PKG_INSTALL=(apt-get install -y -qq)
            DEPS=(git curl wget ca-certificates unzip ffmpeg)
            ;;

        centos|rhel|rocky|almalinux|alma)
            if command -v dnf &>/dev/null; then
                PKG_MANAGER="dnf"
                PKG_UPDATE=(dnf makecache -q)
                PKG_INSTALL=(dnf install -y -q)
            else
                PKG_MANAGER="yum"
                PKG_UPDATE=(yum makecache -q)
                PKG_INSTALL=(yum install -y -q)
            fi

            DEPS=(git curl wget ca-certificates unzip ffmpeg)
            ;;

        fedora)
            PKG_MANAGER="dnf"
            PKG_UPDATE=(dnf makecache -q)
            PKG_INSTALL=(dnf install -y -q)
            DEPS=(git curl wget ca-certificates unzip ffmpeg)
            ;;

        *)
            warn "Unsupported distribution: ${YELLOW}${OS_ID}${RESET}"

            echo -e "${GRAY}────────────────────────────────────────────────────────────────────────────${RESET}"
            echo -e "${WHITE}Officially supported distributions:${RESET}"
            echo -e "${WHITE}Ubuntu, Debian, CentOS, RHEL, Rocky Linux, AlmaLinux, Fedora${RESET}"
            echo -e "${WHITE}Installation may not work correctly on this distribution.${RESET}"
            echo -e "${GRAY}────────────────────────────────────────────────────────────────────────────${RESET}"
            echo ""

            if [[ ! -t 0 || ! -e /dev/tty ]]; then
                error "Cannot request confirmation in a non-interactive session."
                exit 1
            fi

            read -r -p "Continue anyway? [y/N]: " reply </dev/tty

            if [[ ! "$reply" =~ ^[Yy]$ ]]; then
                exit 1
            fi

            PKG_MANAGER="none"
            PKG_UPDATE=(true)
            PKG_INSTALL=()
            DEPS=()
            ;;
    esac

    log "Detected: ${CYAN}${OS_ID}${RESET} ${DIM}${OS_VERSION}${RESET}"
}

install_packages() {
    info "Installing system packages..."

    echo -e "${GRAY}────────────────────────────────────────────────────────────────────────────${RESET}"

    if [[ "$PKG_MANAGER" == "none" ]]; then
        warn "Skipping automatic package installation."
        return 0
    fi

    if ! "${PKG_UPDATE[@]}"; then
        error "Failed to update package metadata."
        exit 1
    fi

    if (( ${#DEPS[@]} > 0 )); then
        if ! "${PKG_INSTALL[@]}" "${DEPS[@]}"; then
            error "Failed to install system dependencies."
            exit 1
        fi
    fi

    log "System packages installed successfully."
    log "Package manager: ${CYAN}${PKG_MANAGER}${RESET}"
}

verify_runtime() {
    info "Verifying application runtime..."

    if ! command -v node &>/dev/null; then
        error "Node.js is not installed or not available in PATH."
        exit 1
    fi

    if ! command -v yarn &>/dev/null; then
        error "Yarn is not installed or not available in PATH."
        exit 1
    fi

    local node_version yarn_version

    node_version="$(node --version)"
    yarn_version="$(yarn --version)"

    if [[ ! "$yarn_version" =~ ^1\. ]]; then
        error "Yarn Classic 1.x is required. Found: ${yarn_version}"
        exit 1
    fi

    log "Node.js: ${CYAN}${node_version}${RESET}"
    log "Yarn: ${CYAN}v${yarn_version}${RESET}"
}

install_dependencies() {
    echo ""
    echo -e "${BOLD}${CYAN} ✦ System Dependencies ✦ ${RESET}"
    echo -e "${GRAY}────────────────────────────────────────────────────────────${RESET}"
    echo -e "${DIM}Install system packages and verify application runtime.${RESET}"
    echo ""

    detect_distro

    echo ""
    install_packages

    echo ""
    verify_runtime

    echo ""
}
