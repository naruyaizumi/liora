#!/usr/bin/env bash

SELECTED_VERSION=""
PREV_BACKUP=""

prompt_commit_sha() {
    echo ""
    say "${BOLD}${WHITE}Commit SHA Input${RESET}"
    rule
    say "${DIM}Enter a commit SHA (7-40 hexadecimal characters).${RESET}"
    say "${DIM}Example: 3ccfb25 or 3ccfb2516895da454790fa6384bfa7d1989d04f3${RESET}"
    rule
    echo ""

    local sha=""
    while :; do
        tty_read sha "Commit SHA: "
        if validate_sha "$sha"; then
            SELECTED_VERSION="$sha"
            log "Selected: ${MAGENTA}${sha}${RESET}"
            return 0
        fi
        error "Invalid SHA format. Use 7-40 hexadecimal characters."
    done
}

select_version() {
    header "Version Selection" "Choose which version of Liora Bot you want to install."

    if [ -n "${LIORA_VERSION:-}" ]; then
        SELECTED_VERSION="$LIORA_VERSION"
        log "Selected: ${MAGENTA}${SELECTED_VERSION}${RESET}"
        return 0
    fi

    local -a versions=()
    local line latest="" choice ver_choice i
    while IFS= read -r line; do
        if [ -n "$line" ]; then versions+=("$line"); fi
    done < <(get_versions)
    if [ "${#versions[@]}" -gt 0 ]; then latest="${versions[0]}"; fi

    if ! can_prompt; then
        SELECTED_VERSION="${latest:-main}"
        log "Selected: ${MAGENTA}${SELECTED_VERSION}${RESET}"
        return 0
    fi

    say "${DIM}Stable releases are recommended for production use.${RESET}"
    echo ""
    if [ "${#versions[@]}" -eq 0 ]; then
        warn "No stable releases found."
        say "  ${GREEN}1${RESET}) ${WHITE}Development Branch${RESET} ${GRAY}(main)${RESET}"
        say "  ${GREEN}2${RESET}) ${WHITE}Specific Commit${RESET}"
    else
        say "  ${GREEN}1${RESET}) ${WHITE}Latest Stable${RESET} ${YELLOW}(${latest})${RESET} ${MAGENTA}${STAR} Recommended${RESET}"
        say "  ${GREEN}2${RESET}) ${WHITE}Development Branch${RESET} ${GRAY}(main)${RESET}"
        say "  ${GREEN}3${RESET}) ${WHITE}Specific Version${RESET}"
        say "  ${GREEN}4${RESET}) ${WHITE}Specific Commit${RESET}"
    fi
    echo ""
    rule

    while :; do
        tty_read choice "Select option [1]: "
        choice="${choice:-1}"
        case "$choice" in
            1)
                SELECTED_VERSION="${latest:-main}"
                break
                ;;
            2)
                if [ "${#versions[@]}" -eq 0 ]; then
                    prompt_commit_sha
                else
                    SELECTED_VERSION="main"
                fi
                break
                ;;
            3 | 4)
                if [ "${#versions[@]}" -eq 0 ]; then
                    error "Invalid option."
                    continue
                fi
                if [ "$choice" = 4 ]; then
                    prompt_commit_sha
                    break
                fi
                echo ""
                for i in "${!versions[@]}"; do
                    say "  ${GREEN}$((i + 1))${RESET}) ${CYAN}${versions[$i]}${RESET}"
                done
                echo ""
                while :; do
                    tty_read ver_choice "Select version [1-${#versions[@]}]: "
                    if [[ "$ver_choice" =~ ^[0-9]+$ ]] && ((ver_choice >= 1 && ver_choice <= ${#versions[@]})); then
                        SELECTED_VERSION="${versions[$((ver_choice - 1))]}"
                        break 2
                    fi
                    error "Invalid selection."
                done
                ;;
            *) error "Invalid option." ;;
        esac
    done

    log "Selected: ${MAGENTA}${SELECTED_VERSION}${RESET}"
    echo ""
}

stop_previous_service() {
    if [ -f "$STATE_FILE" ]; then
        ( load_state && svc_stop ) >/dev/null 2>&1 || true
    fi
}

clone_and_install() {
    header "Repository Installation" "Clone the repository and install required packages."

    PREV_BACKUP=""
    mkdir -p "$(dirname "$WORK_DIR")"

    if [ -d "$WORK_DIR" ]; then
        warn "Installation directory already exists."
        stop_previous_service
        local backup_path="${WORK_DIR}.backup.$(date +%Y%m%d_%H%M%S)"
        mv "$WORK_DIR" "$backup_path" || die "Failed to back up previous installation."
        PREV_BACKUP="$backup_path"
        log "Previous installation moved to: ${DIM}${backup_path}${RESET}"
    fi

    info "Cloning repository..."
    rule
    if ! git clone "$REPO_URL" "$WORK_DIR"; then
        if [ -n "$PREV_BACKUP" ]; then
            rm -rf "$WORK_DIR"
            mv "$PREV_BACKUP" "$WORK_DIR" && warn "Previous installation restored."
        fi
        die "Failed to clone repository."
    fi

    cd "$WORK_DIR" || die "Failed to enter working directory."

    if [ "$SELECTED_VERSION" = main ]; then
        info "Checking out main branch..."
        git checkout main || die "Failed to checkout main branch."
    elif validate_sha "$SELECTED_VERSION"; then
        info "Checking out commit: ${YELLOW}${SELECTED_VERSION}${RESET}"
        git checkout --detach "$SELECTED_VERSION" || die "Failed to checkout commit."
    else
        info "Checking out version: ${YELLOW}${SELECTED_VERSION}${RESET}"
        git checkout --detach "$SELECTED_VERSION" || die "Failed to checkout version."
    fi

    echo "$SELECTED_VERSION" >"$WORK_DIR/.current_version"
    log "Repository ready."
    echo ""

    check_engines "$WORK_DIR" || die "Node.js version requirement not met."

    info "Installing Node.js packages..."
    rule
    pm_install_deps "$WORK_DIR" || die "Failed to install Node.js packages."
    log "Node.js packages installed successfully."
    echo ""
}
