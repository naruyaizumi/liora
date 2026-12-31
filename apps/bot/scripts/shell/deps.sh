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

ensure_bun() {
    info "Looking for Bun..."
    if select_bun; then
        log "Bun: ${CYAN}${BUN_VERSION}${RESET} ${DIM}${BUN_BIN}${RESET}"
        return 0
    fi

    warn "Bun was not found (PATH, ~/.bun/bin, Homebrew)."

    if [ "$PKG_MANAGER" != none ] && { [ "$IS_ROOT" = 1 ] || [ -n "$SUDO_CMD" ] || [ "$IS_TERMUX" = 1 ] || [ "$PKG_MANAGER" = brew ]; }; then
        if confirm "Install Bun with ${PKG_MANAGER}?" Y LIORA_INSTALL_BUN; then
            pkg_refresh || true
            if pkg_install bun; then
                hash -r
                if select_bun; then
                    log "Bun: ${CYAN}${BUN_VERSION}${RESET} ${DIM}${BUN_BIN}${RESET}"
                    return 0
                fi
            fi
            error "Bun installation failed."
        fi
    fi

    error "Bun is required. Install it, then run the installer again:"
    say "  ${DIM}Any${RESET}     curl -fsSL https://bun.sh/install | bash"
    say "  ${DIM}macOS${RESET}    brew install bun"
    say "  ${DIM}Windows${RESET}  winget install OvenBun.Bun   ${DIM}(then use Git Bash or WSL)${RESET}"
    say "  ${DIM}Custom${RESET}   LIORA_BUN=/path/to/bun bash install.sh"
    exit 1
}

install_dependencies() {
    header "System Dependencies" "Detect the platform, install missing tools and locate Bun."
    show_platform
    echo ""
    install_system_packages
    echo ""
    ensure_bun
    echo ""
}
