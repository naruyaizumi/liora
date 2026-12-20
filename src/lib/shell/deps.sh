#!/usr/bin/env bash

show_platform() {
    log "Platform: ${CYAN}$(platform_label)${RESET}"
    if [ "$PKG_MANAGER" = none ]; then
        warn "No supported system package manager detected."
    else
        log "Package manager: ${CYAN}${PKG_MANAGER}${RESET}"
    fi
    if [ "$IS_ROOT" = 1 ]; then
        log "Privileges: ${CYAN}root${RESET}"
    elif [ -n "$SUDO_CMD" ]; then
        log "Privileges: ${CYAN}user (${SUDO_CMD} available)${RESET}"
    else
        log "Privileges: ${CYAN}user${RESET} ${DIM}(no root; user-level install)${RESET}"
    fi
}

install_system_packages() {
    local -a missing_req=() missing_opt=()
    local t

    if ! has_cmd git; then missing_req+=(git); fi
    for t in curl wget unzip ffmpeg; do
        if ! has_cmd "$t"; then missing_opt+=("$t"); fi
    done

    if [ "${#missing_req[@]}" -eq 0 ] && [ "${#missing_opt[@]}" -eq 0 ]; then
        log "System tools already present."
        return 0
    fi

    local list="${missing_req[*]:-} ${missing_opt[*]:-}"
    info "Missing tools:${YELLOW}${list}${RESET}"

    local can_install=1
    if [ "${LIORA_SKIP_DEPS:-0}" = 1 ] || [ "$PKG_MANAGER" = none ]; then can_install=0; fi
    if [ "$IS_ROOT" != 1 ] && [ -z "$SUDO_CMD" ] && [ "$IS_TERMUX" != 1 ] && [ "$OS_KIND" != windows ] && [ "$PKG_MANAGER" != brew ]; then can_install=0; fi

    if [ "$can_install" = 0 ]; then
        if [ "${#missing_req[@]}" -gt 0 ]; then die "Required tool(s) missing:${missing_req[*]}. Install them manually and run the installer again."; fi
        warn "Skipping optional tools. Some bot features may be unavailable."
        return 0
    fi

    pkg_refresh || warn "Package metadata refresh failed; continuing."

    if [ "${#missing_req[@]}" -gt 0 ]; then
        pkg_install "${missing_req[@]}" || die "Failed to install:${missing_req[*]}"
        log "Installed: ${missing_req[*]}"
    fi
    if [ "${#missing_opt[@]}" -gt 0 ]; then
        for t in "${missing_opt[@]}"; do
            if pkg_install "$t" >/dev/null 2>&1; then
                log "Installed: ${t}"
            else
                warn "Could not install ${t} (optional)."
            fi
        done
    fi
    hash -r
}

ensure_node() {
    info "Looking for Node.js..."
    if select_node; then
        log "Node.js: ${CYAN}${NODE_VERSION}${RESET} ${DIM}${NODE_BIN}${RESET}"
        return 0
    fi

    warn "Node.js was not found (PATH, nvm, fnm, volta, asdf, mise, n, Homebrew, Termux)."

    if [ "$PKG_MANAGER" != none ] && { [ "$IS_ROOT" = 1 ] || [ -n "$SUDO_CMD" ] || [ "$IS_TERMUX" = 1 ] || [ "$PKG_MANAGER" = brew ]; }; then
        if confirm "Install Node.js with ${PKG_MANAGER}?" Y LIORA_INSTALL_NODE; then
            pkg_refresh || true
            if pkg_install node; then
                hash -r
                if select_node; then
                    log "Node.js: ${CYAN}${NODE_VERSION}${RESET} ${DIM}${NODE_BIN}${RESET}"
                    return 0
                fi
            fi
            error "Node.js installation failed."
        fi
    fi

    error "Node.js is required. Install any version, then run the installer again:"
    say "  ${DIM}Termux${RESET}   pkg install nodejs"
    say "  ${DIM}Debian${RESET}   apt install nodejs npm   ${DIM}or nvm / fnm / volta${RESET}"
    say "  ${DIM}macOS${RESET}    brew install node"
    say "  ${DIM}Windows${RESET}  winget install OpenJS.NodeJS   ${DIM}(then use Git Bash or WSL)${RESET}"
    say "  ${DIM}Custom${RESET}   LIORA_NODE=/path/to/node bash install.sh"
    exit 1
}

install_dependencies() {
    header "System Dependencies" "Detect the platform, install missing tools and locate Node.js."
    show_platform
    echo ""
    install_system_packages
    echo ""
    ensure_node
    echo ""
}
